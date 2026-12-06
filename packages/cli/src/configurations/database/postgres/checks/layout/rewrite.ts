import { isUtf8 } from 'node:buffer';
import type { Node } from '@pgsql/types';
import type { Session } from '#cli/types/tools.ts';
import type { RunCache } from '#cli/types/system.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { SQL_FILES } from '#cli/config/configurations/sql.ts';
import { applyLayoutEdits } from '#cli/configurations/text-edits.ts';
import type { LayoutEdit } from '#cli/types/configurations/shared.ts';
import { selectFormat, buildPathIgnores } from '#cli/settings/tables.ts';
import { getPosition, replaceRanges } from '#cli/system/text/positions.ts';
import type { SqlFile, SqlStatement, SqlNodeFields } from '#cli/types/parsers.ts';
import type { PlannedCheck, CheckFinding, CheckSession } from '#cli/types/engine.ts';
import { parseSqlFile, listSqlTokens, listNodeFields } from '#cli/parsers/code/sql.ts';

import type {
    Migration,
    LayoutFormat,
    RewriteCompare,
    PostgresLayoutFinding,
} from '#cli/types/configurations/postgres.ts';
import {
    getForwardText,
    readParsedMigrations,
    listUnfrozenMigrations,
} from '#cli/configurations/database/postgres/checks/migrations.ts';
import {
    MASK_FILLER,
    POSITION_KEYS,
    SQL_SPACE_RUN,
    COMMENT_TOKENS,
    LONE_LINE_FEED,
    LIST_PUNCTUATION,
} from '#cli/config/configurations/postgres/layout.ts';

/**
Find the `String` node that holds the body of a function or a DO block in its parse tree.
*/
function findBodyNode(statement: SqlStatement): SqlNodeFields['String'] | undefined {
    let options: Node[] | undefined;
    if (statement.kind === 'DoStmt') options = statement.fields.args;
    else if (statement.kind === 'CreateFunctionStmt') options = statement.fields.options;
    const body = listNodeFields(options, 'DefElem').find(({ defname }) => defname === 'as')?.arg;
    if (body === undefined) return undefined;
    if ('String' in body) return body.String;
    return 'List' in body ? listNodeFields(body.List.items, 'String')[0] : undefined;
}

/**
Map the body node of each function and DO block to its text without its line comments and its layout. A run of the
white space that Postgres reads between tokens drops out where it touches `(`, `)`, or `,`, and every other run reads as
one space. Each string, quoted name, and dollar quote of the body keeps its text. So does any other white space
character, such as U+00A0, which Postgres reads as part of a name. A change to one of them, two tokens that merge into
one, a token that splits in two, or a comma that moves past a token then changes the body. A `--` inside a string of the
body starts no comment.
*/
function listBodyTexts(statements: readonly SqlStatement[]): Map<unknown, string> {
    const bodies = new Map<unknown, string>();
    for (const statement of statements) {
        const body = findBodyNode(statement);
        if (body?.sval === undefined) continue;
        const tokens = listSqlTokens(body.sval).toArray();
        const comments = tokens.filter(({ kind }) => kind === 'line-comment');
        const blanked = replaceRanges(body.sval, ' '.repeat(body.sval.length), comments);
        const kept = tokens.filter(({ kind }) => !COMMENT_TOKENS.has(kind));
        const masked = replaceRanges(blanked, MASK_FILLER.repeat(blanked.length), kept);
        let compared = '';
        let at = 0;
        for (const { index, 0: run } of masked.matchAll(SQL_SPACE_RUN)) {
            const isBesideList =
                LIST_PUNCTUATION.has(blanked.charAt(index - 1)) ||
                LIST_PUNCTUATION.has(blanked.charAt(index + run.length));
            compared += `${blanked.slice(at, index)}${isBesideList ? '' : ' '}`;
            at = index + run.length;
        }
        bodies.set(body, compared + blanked.slice(at));
    }
    return bodies;
}

/**
Serialize the statements without their positions. A grant on several objects reads as one grant for each object, so
that a fix may split it. A function reads its SET and RESET options in the order written, and its other options sorted
and without a lone SECURITY INVOKER, so that a fix may sort its clauses and write SECURITY INVOKER. For `bodies`, the
body of each function and DO block reads without its line comments and its layout, so that a fix may lay out its code
and refill its comments, and every other string reads as it is.
*/
function serializeStatements(statements: readonly SqlStatement[], compare: RewriteCompare): string[] {
    const bodies = compare === 'bodies' ? listBodyTexts(statements) : new Map<unknown, string>();
    const replaceValue = (key: string, value: unknown): unknown => {
        if (POSITION_KEYS.has(key)) return undefined;
        const body = bodies.get(value);
        return body === undefined ? value : { sval: body };
    };
    return statements.flatMap(({ kind, fields }) => {
        if (kind === 'CreateFunctionStmt') {
            // Postgres applies SET and RESET in the order written, and reads the other options in any order. A lone
            // SECURITY INVOKER equals no SECURITY, and Postgres refuses a second SECURITY. The options stand apart from
            // the other fields, whose order then stays the same when a fix writes the first option of a function.
            const options = listNodeFields(fields.options, 'DefElem');
            const securities = options.filter(({ defname }) => defname === 'security');
            // SECURITY INVOKER holds a false Boolean, and SECURITY DEFINER a true one.
            const compared =
                securities.length === 1
                    ? securities.filter(
                          ({ arg }) => arg === undefined || !('Boolean' in arg) || arg.Boolean.boolval === true,
                      )
                    : securities;
            const sorted = [
                ...options.filter(({ defname }) => defname !== 'set' && defname !== 'security'),
                ...compared,
            ]
                .map((option) => JSON.stringify(option, replaceValue))
                .toSorted();
            const settings = options.filter(({ defname }) => defname === 'set');
            return [JSON.stringify({ [kind]: { ...fields, options: undefined }, sorted, settings }, replaceValue)];
        }
        const targets = kind === 'GrantStmt' ? (fields.objects ?? []) : [];
        const written = targets.length > 1 ? targets.map((target) => ({ ...fields, objects: [target] })) : [fields];
        return written.map((grantFields) => JSON.stringify({ [kind]: grantFields }, replaceValue));
    });
}

function hasSameStatements(before: SqlFile, after: SqlFile, compare: RewriteCompare): boolean {
    if (after.error !== undefined) return false;
    const [previous, next] = [
        serializeStatements(before.statements, compare),
        serializeStatements(after.statements, compare),
    ];
    if (compare !== 'reordered') return previous.join('\n') === next.join('\n');
    return previous.toSorted().join('\n') === next.toSorted().join('\n');
}

/**
Convert a text to LF line ends and parse it, and tell the line end that its file writes. The layout rules read a file
that ends every line with CRLF as LF text, so that a carriage return counts in no line width and stands in no rewritten
line. The statements come from the LF text, so that their offsets match it.
*/
async function parseLayoutText(
    text: string,
    cache: RunCache,
): Promise<{ text: string; lineEnd: string; parsed: SqlFile }> {
    const isCrlf = text.includes('\r\n') && !LONE_LINE_FEED.test(text);
    const lfText = isCrlf ? text.replaceAll('\r\n', '\n') : text;
    return { text: lfText, lineEnd: isCrlf ? '\r\n' : '\n', parsed: await parseSqlFile(lfText, cache) };
}

/**
Read what a layout check works on: the migrations after the frozen ones, and the format of SQL files, whose print width
and indent the layout rules follow.
*/
async function readLayoutInput(
    session: Session,
    planned: PlannedCheck,
): Promise<{ migrations: Migration[]; format: LayoutFormat }> {
    const migrations = listUnfrozenMigrations(await readParsedMigrations(session, planned), planned);
    const {
        print_width: width,
        indent_style: style,
        indent_width: size,
    } = selectFormat(planned.scope.settings.tables.format, SQL_FILES, planned.scope.path);
    return { migrations, format: { width, unit: style === 'tab' ? '\t' : ' '.repeat(size) } };
}

/**
Rewrite the forward part of a migration with a layout fix, and tell whether the file changed. A file that ends every
line with CRLF is edited with LF line ends and written back with CRLF. The fix reads the file as it is now, because an earlier fix of the same run may have written it. The file is written only when its statements,
without their positions, stay the same: in the same order for `same` and `bodies`, and in any order for `reordered`.
*/
async function rewriteMigration(
    session: CheckSession,
    migration: Migration,
    edit: (written: Migration) => Promise<string>,
    compare: RewriteCompare,
): Promise<boolean> {
    const files = openFiles(session.root);
    const contents = files.read(migration.path);
    if (contents === undefined || !isUtf8(contents.bytes)) return false;
    const source = contents.bytes.toString('utf8');
    const forward = getForwardText(source);
    const { text, lineEnd, parsed: before } = await parseLayoutText(forward, session.cache);
    if (before.error !== undefined) return false;
    const rewritten = await edit({ ...migration, text, source: before.source, statements: before.statements });
    if (rewritten === text || !hasSameStatements(before, await parseSqlFile(rewritten, session.cache), compare))
        return false;
    const written = rewritten.split('\n').join(lineEnd);
    files.write(migration.path, { bytes: Buffer.from(written + source.slice(forward.length)), mode: contents.mode });
    return true;
}

/**
Report the findings of a layout check in the migrations after the frozen ones, each where it starts. An edit is a
fixable finding, and a finding without a form has no fix.
*/
export async function reportLayoutEdits(
    session: Session,
    planned: PlannedCheck,
    listFindings: (
        migration: Migration,
        format: LayoutFormat,
    ) => PostgresLayoutFinding[] | Promise<PostgresLayoutFinding[]>,
): Promise<CheckFinding[]> {
    const { migrations, format } = await readLayoutInput(session, planned);
    const findings = await Promise.all(
        migrations.map(async (migration) => {
            const { text, parsed } = await parseLayoutText(migration.text, session.cache);
            const listed = await listFindings(
                { ...migration, text, source: parsed.source, statements: parsed.statements },
                format,
            );
            return listed.map(({ range, rule, message, form }) => ({
                file: migration.path,
                ...getPosition(text, range.start),
                rule,
                message,
                ...(form !== undefined && { fixable: true }),
            }));
        }),
    );
    return findings.flat();
}

/**
Write the edits of a layout fix into each migration after the frozen ones, one pass after another, and list the
migrations that changed. Each pass reads the file as the pass before it left it, and leaves out an edit in a migration
where an ignore record accepts its rule.
*/
export async function fixLayoutEdits(
    session: CheckSession,
    planned: PlannedCheck,
    passes: ReadonlyArray<(migration: Migration, format: LayoutFormat) => LayoutEdit[] | Promise<LayoutEdit[]>>,
    compare: RewriteCompare,
): Promise<string[]> {
    const { migrations, format } = await readLayoutInput(session, planned);
    const listIgnores = buildPathIgnores(planned.scope.settings, planned.check);
    const written = await Promise.all(
        migrations.map(async (migration) => {
            // A record that names no rule accepts every rule.
            const ignoredRules = new Set(listIgnores(migration.path).map(({ rule }) => rule));
            let isChanged = false;
            for (const listEdits of passes) {
                const isWritten = await rewriteMigration(
                    session,
                    migration,
                    async (read) => {
                        const edits = await listEdits(read, format);
                        return applyLayoutEdits(
                            read.text,
                            edits.filter(({ rule }) => !ignoredRules.has(undefined) && !ignoredRules.has(rule)),
                        );
                    },
                    compare,
                );
                isChanged ||= isWritten;
            }
            return isChanged ? [migration.path] : [];
        }),
    );
    return written.flat();
}
