import { openFiles } from '#cli/system/files/open.ts';
import { parseSqlFile } from '#cli/parsers/code/sql.ts';
import { decodeUtf8 } from '#cli/system/files/reads.ts';
import { isAcceptedFinding } from '#cli/engine/results.ts';
import type { CheckSession } from '#cli/types/engine/run.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import type { SqlFile, SqlStatement } from '#cli/types/parsers.ts';
import type { Migration } from '#cli/types/configurations/database.ts';
import { POSITION_KEYS } from '#cli/config/configurations/postgres/layout.ts';
import { extractForwardText } from '#cli/configurations/database/postgres/checks/migrations.ts';

function writeStatements(statements: readonly SqlStatement[]): string[] {
    return statements.map(({ kind, fields }) =>
        JSON.stringify({ [kind]: fields }, (key, value: unknown) => (POSITION_KEYS.has(key) ? undefined : value)),
    );
}

function keepsStatements(before: SqlFile, after: SqlFile, compare: 'same' | 'reordered'): boolean {
    if (after.error !== undefined) return false;
    const [previous, next] = [writeStatements(before.statements), writeStatements(after.statements)];
    if (compare === 'same') return previous.join('\n') === next.join('\n');
    return previous.toSorted().join('\n') === next.toSorted().join('\n');
}

/**
Rewrite the forward part of a migration with a layout fix, and tell whether the file changed. The fix reads the file as
it is now, because an earlier fix of the same run may have written it. The file is written only when its statements,
without their positions, stay the same: in the same order for `same`, and in any order for `reordered`.
*/
export async function rewriteMigration(
    session: CheckSession,
    migration: Migration,
    edit: (written: Migration) => string,
    compare: 'same' | 'reordered',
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
Tell whether a layout fix may change a rule in a migration: no [[ignore]] record accepts the findings of that rule
there.
*/
export function isFixAllowed(session: CheckSession, planned: PlannedCheck, path: string, rule: string): boolean {
    return !isAcceptedFinding(session.settings.ignore, { check: planned.check.id, file: path, rule });
}
