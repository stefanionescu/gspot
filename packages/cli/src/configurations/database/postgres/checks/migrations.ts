import { posix } from 'node:path';
import { remember } from '#cli/system/cache.ts';
import { CheckStop } from '#cli/system/errors.ts';
import { getTable } from '#cli/settings/tables.ts';
import type { Session } from '#cli/types/tools.ts';
import type { SqlToken } from '#cli/types/parsers.ts';
import { compareText } from '#cli/system/text/order.ts';
import { listPathTags } from '#cli/repository/files/tags.ts';
import { readTrackedText } from '#cli/system/files/reads.ts';
import { parseSqlFile, listSqlTokens } from '#cli/parsers/code/sql.ts';
import type { PlannedCheck, CheckSession } from '#cli/types/engine.ts';
import { FROZEN_ALL, FROZEN_NONE } from '#cli/config/settings/tables.ts';
import { SYNTAX_RULE, SQL_EXTENSION } from '#cli/config/configurations/shared.ts';
import { readHead, readCommittedTexts } from '#cli/repository/revisions/files.ts';
import { listCheckedFiles, buildCheckedFileMatcher } from '#cli/engine/plan/files.ts';
import type { Migration, MigrationRead } from '#cli/types/configurations/postgres.ts';

import {
    MIGRATION_DOWN,
    MIGRATION_VERSION,
    DOWN_MIGRATION_SUFFIX,
    MIGRATION_SYNTAX_SKIP,
    PRISMA_MIGRATION_FILE,
} from '#cli/config/configurations/postgres/migrations.ts';

const MIGRATIONS = Symbol('migrations');

async function parseMigrations(
    session: Session,
    paths: Array<Pick<Migration, 'path' | 'version'>>,
): Promise<Migration[]> {
    const migrations: Migration[] = [];
    for (const { path, version } of paths) {
        const text = getForwardText(readTrackedText(session.cache, path));
        const name = posix.basename(path);
        const parsed = await parseSqlFile(text, session.cache);
        migrations.push({
            path,
            name,
            version,
            text,
            source: parsed.source,
            statements: parsed.statements,
            ...(parsed.error !== undefined && { error: parsed.error }),
        });
    }
    return migrations;
}

function parseMigrationVersion(path: string): string | undefined {
    const name = posix.basename(path);
    const versioned = name === PRISMA_MIGRATION_FILE ? posix.basename(posix.dirname(path)) : name;
    return MIGRATION_VERSION.exec(versioned)?.groups?.['version']?.replaceAll('_', '.');
}

export async function readMigrations(session: Session, planned: PlannedCheck): Promise<MigrationRead> {
    const paths = listCheckedFiles(planned)
        .map(({ path }) => path)
        // A .down.sql file holds the rollback of a migration, which the checks leave alone.
        .filter((path) => path.endsWith(SQL_EXTENSION) && !path.endsWith(DOWN_MIGRATION_SUFFIX));
    if (paths.length === 0) return { migrations: [], findings: [] };
    const key = JSON.stringify(paths);
    const migrations = await remember(session.cache, MIGRATIONS, key, () =>
        parseMigrations(
            session,
            paths
                .map((path) => ({
                    path,
                    version: parseMigrationVersion(path) ?? '',
                }))
                .toSorted(
                    (left, right) =>
                        compareMigrationVersions(left.version, right.version) || compareText(left.path, right.path),
                ),
        ),
    );
    return {
        migrations,
        findings: migrations.flatMap(({ path, error }) =>
            error === undefined
                ? []
                : [{ file: path, line: error.line, column: error.column, rule: SYNTAX_RULE, message: error.text }],
        ),
    };
}

/**
Skip the check when a migration does not parse, which postgres/migration-order reports.
*/
export async function readParsedMigrations(session: Session, planned: PlannedCheck): Promise<Migration[]> {
    const { migrations, findings } = await readMigrations(session, planned);
    if (findings.length > 0) throw new CheckStop('skipped', MIGRATION_SYNTAX_SKIP);
    return migrations;
}

export function compareMigrationVersions(left: string, right: string): number {
    const first = left.replaceAll('_', '.').split('.');
    const second = right.replaceAll('_', '.').split('.');
    for (let index = 0; index < Math.max(first.length, second.length); index += 1) {
        const before = BigInt(first[index] ?? '0');
        const after = BigInt(second[index] ?? '0');
        if (before !== after) return before < after ? -1 : 1;
    }
    return 0;
}

export function selectFrozenMigrations(paths: string[], through: string): Set<string> {
    if (through === FROZEN_NONE) return new Set();
    const cutoff = MIGRATION_VERSION.exec(through)?.groups?.['version'];
    return new Set(
        paths.filter((path) => {
            const version = parseMigrationVersion(path);
            return (
                through === FROZEN_ALL ||
                (version !== undefined && cutoff !== undefined && compareMigrationVersions(version, cutoff) <= 0)
            );
        }),
    );
}

export function listUnfrozenMigrations(migrations: Migration[], planned: PlannedCheck): Migration[] {
    const frozen = selectFrozenMigrations(
        migrations.map(({ path }) => path),
        getTable(planned.scope.settings, 'postgres').frozen_through,
    );
    return migrations.filter(({ path }) => !frozen.has(path));
}

export function getForwardText(text: string): string {
    for (const token of listSqlTokens(text)) {
        if (token.kind !== 'line-comment') continue;
        const lineStart = text.lastIndexOf('\n', token.start - 1) + 1;
        if (MIGRATION_DOWN.test(text.slice(lineStart, token.end))) return text.slice(0, lineStart);
    }
    return text;
}

/**
Tell whether a comment sits directly above the line of an offset. The comment starts its own line and ends on the line
above, so a comment after the statement above does not count. The tokens leave out a `--` inside a string or a dollar
body.
*/
export function hasCommentAbove(text: string, start: number): boolean {
    const lineStart = text.lastIndexOf('\n', start - 1) + 1;
    let above: SqlToken | undefined;
    for (const token of listSqlTokens(text)) {
        if (token.end > lineStart) break;
        if (token.kind === 'line-comment' || token.kind === 'block-comment') above = token;
    }
    if (above === undefined) return false;
    return (
        text.slice(text.lastIndexOf('\n', above.start - 1) + 1, above.start).trim() === '' &&
        text.indexOf('\n', above.end) === lineStart - 1 &&
        text.slice(above.end, lineStart).trim() === ''
    );
}

const COMMITTED_MIGRATIONS = Symbol('committed migrations');

/**
Read the text of every migration of the scope in the base revision, also of a migration that the change deletes or
renames. The test of the files that the check reads selects the paths, as it selects the planned migrations, so the
checks of a scope with the same files table share one read.
*/
export async function readCommittedMigrations(
    session: CheckSession,
    planned: PlannedCheck,
): Promise<Map<string, string>> {
    const revision = session.selection?.base ?? 'HEAD';
    const commit = revision === 'HEAD' ? await readHead(session.root, session.cancelSignal) : revision;
    if (commit === undefined) return new Map<string, string>();
    const key = JSON.stringify([commit, planned.check.files ?? planned.configuration?.files, planned.scope.path]);
    return remember(session.cache, COMMITTED_MIGRATIONS, key, async () => {
        const isChecked = buildCheckedFileMatcher(planned);
        return readCommittedTexts(
            session.root,
            // A .down.sql file holds the rollback of a migration, which the checks leave alone.
            (path) =>
                path.endsWith(SQL_EXTENSION) &&
                !path.endsWith(DOWN_MIGRATION_SUFFIX) &&
                isChecked({ path, tags: listPathTags(path), kind: 'source' }),
            commit,
            session.cancelSignal,
        );
    });
}
