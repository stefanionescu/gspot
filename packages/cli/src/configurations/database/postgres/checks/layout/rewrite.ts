import type { Session } from '#cli/types/tools.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { selectFormat } from '#cli/settings/tables.ts';
import { parseSqlFile } from '#cli/parsers/code/sql.ts';
import { decodeUtf8 } from '#cli/system/files/reads.ts';
import { isAcceptedFinding } from '#cli/engine/results.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { SQL_FILES } from '#cli/config/configurations/language.ts';
import type { SqlFile, SqlStatement } from '#cli/types/parsers.ts';
import type { CheckFinding, CheckSession } from '#cli/types/engine/run.ts';
import { COMMENT_TEXT, POSITION_KEYS, WHITESPACE_RUN } from '#cli/config/configurations/postgres/layout.ts';
import type { Migration, LayoutEdit, LayoutFormat, RewriteCompare } from '#cli/types/configurations/database.ts';

import {
    extractForwardText,
    readParsedMigrations,
    listUnfrozenMigrations,
} from '#cli/configurations/database/postgres/checks/migrations.ts';

/**
Write the statements without their positions. A grant on several objects reads as one grant for each object, so that a
fix may split it. For `comments`, each string leaves out its comments and reads each run of white space as one space,
so that a fix may refill the comments of a function body.
*/
function writeStatements(statements: readonly SqlStatement[], compare: RewriteCompare): string[] {
    const readValue = (key: string, value: unknown): unknown => {
        if (POSITION_KEYS.has(key)) return undefined;
        if (compare !== 'comments' || typeof value !== 'string') return value;
        return value.replaceAll(COMMENT_TEXT, '').replaceAll(WHITESPACE_RUN, ' ').trim();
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
Rewrite the forward part of a migration with a layout fix, and tell whether the file changed. The fix reads the file as
it is now, because an earlier fix of the same run may have written it. The file is written only when its statements,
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
    const text = extractForwardText(source);
    const before = await parseSqlFile(text, session.cache);
    if (before.error !== undefined) return false;
    const rewritten = edit({ ...migration, text, statements: before.statements });
    if (rewritten === text || !keepsStatements(before, await parseSqlFile(rewritten, session.cache), compare))
        return false;
    files.write(migration.path, { bytes: Buffer.from(rewritten + source.slice(text.length)), mode: contents.mode });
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
Report the edits of a layout fix in the migrations after the frozen ones, each as a fixable finding where it starts.
*/
export async function reportLayoutEdits(
    session: Session,
    planned: PlannedCheck,
    listEdits: (migration: Migration) => LayoutEdit[],
): Promise<CheckFinding[]> {
    const migrations = listUnfrozenMigrations(await readParsedMigrations(session, planned), planned);
    return migrations.flatMap((migration) =>
        listEdits(migration).map(({ range, rule, message }) => ({
            file: migration.path,
            ...getPosition(migration.text, range.start),
            rule,
            message,
            fixable: true,
        })),
    );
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
