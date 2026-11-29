import type { Node } from '@pgsql/types';
import type { Session } from '#cli/types/tools.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { selectFormat } from '#cli/settings/tables.ts';
import { decodeUtf8 } from '#cli/system/files/reads.ts';
import { isAcceptedFinding } from '#cli/engine/results.ts';
import { SQL_FILES } from '#cli/config/configurations/sql.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { getPosition, replaceRanges } from '#cli/system/text/positions.ts';
import type { CheckFinding, CheckSession } from '#cli/types/engine/run.ts';
import type { SqlFile, SqlStatement, SqlNodeFields } from '#cli/types/parsers.ts';
import { parseSqlFile, listSqlTokens, findNodeFields, listNodeFields } from '#cli/parsers/code/sql.ts';
import { POSITION_KEYS, LONE_LINE_FEED, WHITESPACE_RUN } from '#cli/config/configurations/postgres/layout.ts';

import type {
    Migration,
    LayoutEdit,
    LayoutFormat,
    LayoutFinding,
    RewriteCompare,
} from '#cli/types/configurations/database.ts';
import {
    extractForwardText,
    readParsedMigrations,
    listUnfrozenMigrations,
} from '#cli/configurations/database/postgres/checks/migrations.ts';

/**
Find the `String` node that holds the body of a function or a DO block in its parse tree.
*/
function findBodyNode(statement: SqlStatement): SqlNodeFields['String'] | undefined {
    let options: Node[] | undefined;
    if (statement.kind === 'DoStmt') options = statement.fields.args;
    else if (statement.kind === 'CreateFunctionStmt') options = statement.fields.options;
    const body = listNodeFields(options, 'DefElem').find(({ defname }) => defname === 'as')?.arg;
    return findNodeFields(body, 'String') ?? listNodeFields(findNodeFields(body, 'List')?.items, 'String')[0];
}

/**
Map the body node of each function and DO block to its text without its line comments, with each run of white space as
one space. A `--` inside a string of the body starts no comment, so a change to it changes the body.
*/
function listBodyTexts(statements: readonly SqlStatement[]): Map<unknown, string> {
    const bodies = new Map<unknown, string>();
    for (const statement of statements) {
        const body = findBodyNode(statement);
        if (body?.sval === undefined) continue;
        const comments = listSqlTokens(body.sval).filter(({ kind }) => kind === 'line-comment');
        const blanked = replaceRanges(body.sval, ' '.repeat(body.sval.length), comments.toArray());
        bodies.set(body, blanked.replaceAll(WHITESPACE_RUN, ' ').trim());
    }
    return bodies;
}

/**
Write the statements without their positions. A grant on several objects reads as one grant for each object, so that a
fix may split it. For `comments`, the body of each function and DO block reads without its line comments and with each
run of white space as one space, so that a fix may refill its comments, and every other string reads as it is.
*/
function writeStatements(statements: readonly SqlStatement[], compare: RewriteCompare): string[] {
    const bodies = compare === 'comments' ? listBodyTexts(statements) : new Map<unknown, string>();
    const readValue = (key: string, value: unknown): unknown => {
        if (POSITION_KEYS.has(key)) return undefined;
        const body = bodies.get(value);
        return body === undefined ? value : { sval: body };
    };
    return statements.flatMap(({ kind, fields }) => {
        const targets = kind === 'GrantStmt' ? (fields.objects ?? []) : [];
        const written = targets.length > 1 ? targets.map((target) => ({ ...fields, objects: [target] })) : [fields];
        return written.map((grantFields) => JSON.stringify({ [kind]: grantFields }, readValue));
    });
}

function keepsStatements(before: SqlFile, after: SqlFile, compare: RewriteCompare): boolean {
    if (after.error !== undefined) return false;
    const [previous, next] = [writeStatements(before.statements, compare), writeStatements(after.statements, compare)];
    if (compare !== 'reordered') return previous.join('\n') === next.join('\n');
    return previous.toSorted().join('\n') === next.toSorted().join('\n');
}

/**
Read a text with LF line ends, and the line end that its file writes. The layout rules read a file that ends every
line with CRLF as LF text, so that a carriage return counts in no line width and stands in no rewritten line.
*/
function readLineEnds(text: string): { text: string; lineEnd: string } {
    const isCrlf = text.includes('\r\n') && !LONE_LINE_FEED.test(text);
    return isCrlf ? { text: text.replaceAll('\r\n', '\n'), lineEnd: '\r\n' } : { text, lineEnd: '\n' };
}

/**
Rewrite the forward part of a migration with a layout fix, and tell whether the file changed. A file that ends every
line with CRLF is edited with LF line ends and written back with CRLF. The fix reads the file as it is now, because an earlier fix of the same run may have written it. The file is written only when its statements,
without their positions, stay the same: in the same order for `same` and `comments`, and in any order for `reordered`.
*/
async function rewriteMigration(
    session: CheckSession,
    migration: Migration,
    edit: (written: Migration) => string,
    compare: RewriteCompare,
): Promise<boolean> {
    const files = openFiles(session.root);
    const contents = files.read(migration.path);
    const source = contents === undefined ? undefined : decodeUtf8(contents.bytes);
    if (contents === undefined || source === undefined) return false;
    const forward = extractForwardText(source);
    const { text, lineEnd } = readLineEnds(forward);
    const before = await parseSqlFile(text, session.cache);
    if (before.error !== undefined) return false;
    const rewritten = edit({ ...migration, text, statements: before.statements });
    if (rewritten === text || !keepsStatements(before, await parseSqlFile(rewritten, session.cache), compare))
        return false;
    const written = rewritten.split('\n').join(lineEnd);
    files.write(migration.path, { bytes: Buffer.from(written + source.slice(forward.length)), mode: contents.mode });
    return true;
}

/**
Write the edits of a layout fix into a text, from the last edit up so that the offsets of the edits above stay true.
*/
function applyLayoutEdits(text: string, edits: readonly LayoutEdit[]): string {
    let written = text;
    // An edit that replaces text goes before an insertion at the same offset, so that the insertion keeps its place.
    const lastFirst = edits.toSorted(
        (one, other) => other.range.start - one.range.start || other.range.end - one.range.end,
    );
    for (const { range, form } of lastFirst)
        written = `${written.slice(0, range.start)}${form}${written.slice(range.end)}`;
    return written;
}

export function readLayoutFormat(planned: PlannedCheck): LayoutFormat {
    const {
        print_width: width,
        indent_style: style,
        indent_width: size,
    } = selectFormat(planned.scope.settings, SQL_FILES);
    return { width, unit: style === 'tab' ? '\t' : ' '.repeat(size) };
}

/**
Read the white space at the start of the line of an offset.
*/
export function readLineIndent(text: string, offset: number): string {
    const line = text.slice(text.lastIndexOf('\n', offset - 1) + 1, offset);
    return line.slice(0, line.length - line.trimStart().length);
}

/**
Report the findings of a layout check in the migrations after the frozen ones, each where it starts. An edit is a
fixable finding, and a finding without a form has no fix.
*/
export async function reportLayoutEdits(
    session: Session,
    planned: PlannedCheck,
    listFindings: (migration: Migration) => LayoutFinding[],
): Promise<CheckFinding[]> {
    const migrations = listUnfrozenMigrations(await readParsedMigrations(session, planned), planned);
    const findings = await Promise.all(
        migrations.map(async (migration) => {
            const { text } = readLineEnds(migration.text);
            // The statements of a CRLF file are read again at their offsets in the text with LF line ends.
            const { statements } = text === migration.text ? migration : await parseSqlFile(text, session.cache);
            return listFindings({ ...migration, text, statements }).map(({ range, rule, message, form }) => ({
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
    passes: ReadonlyArray<(migration: Migration) => LayoutEdit[]>,
    compare: RewriteCompare,
): Promise<string[]> {
    const migrations = listUnfrozenMigrations(await readParsedMigrations(session, planned), planned);
    const check = planned.check.id;
    const written = await Promise.all(
        migrations.map(async (migration) => {
            let isChanged = false;
            for (const listEdits of passes) {
                const isWritten = await rewriteMigration(
                    session,
                    migration,
                    (read) =>
                        applyLayoutEdits(
                            read.text,
                            listEdits(read).filter(
                                ({ rule }) =>
                                    !isAcceptedFinding(session.settings.ignore, { check, file: read.path, rule }),
                            ),
                        ),
                    compare,
                );
                isChanged ||= isWritten;
            }
            return isChanged ? [migration.path] : [];
        }),
    );
    return written.flat();
}
