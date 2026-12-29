import { posix } from 'node:path';
import { remember } from '#cli/system/cache.ts';
import { CheckStop } from '#cli/system/errors.ts';
import { getTable } from '#cli/settings/tables.ts';
import type { Session } from '#cli/types/tools.ts';
import type { Scope } from '#cli/types/settings.ts';
import { compareText } from '#cli/system/text/order.ts';
import { listPathTags } from '#cli/repository/files/tags.ts';
import { readTrackedText } from '#cli/system/files/reads.ts';
import { listSqlTokens } from '#cli/parsers/code/sql/tokens.ts';
import { listNestedScopePaths } from '#cli/repository/scopes.ts';
import { parseSqlFile } from '#cli/parsers/code/sql/statements.ts';
import { POSTGRES_MIGRATIONS_PATH } from '#cli/config/manifests.ts';
import { SYNTAX_RULE, SQL_EXTENSION } from '#cli/config/configurations/shared.ts';
import { readHead, readCommittedTexts } from '#cli/repository/revisions/files.ts';
import type { CheckCode, PlannedCheck, CheckFinding } from '#cli/types/engine.ts';
import { listCheckedFiles, buildCheckedFileMatcher } from '#cli/engine/plan/files.ts';
import { FROZEN_ALL, FROZEN_NONE, FROZEN_VERSION } from '#cli/config/settings/tables.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';

import type {
    Migration,
    MigrationRead,
    MigrationCheck,
    MigrationSession,
    MigrationSnapshot,
} from '#cli/types/configurations/postgres/schema.ts';
import {
    MIGRATION_DOWN,
    MIGRATION_SKIP,
    MIGRATION_RULES,
    DEPENDENCY_CHECKS,
    MIGRATION_VERSION,
    MIGRATION_ORDER_CHECK,
    DOWN_MIGRATION_SUFFIX,
    PRISMA_MIGRATION_FILE,
    ZERO_VERSION_COMPONENT,
    MISSING_VERSION_MESSAGE,
    TEST_DEPENDENCIES_CHECK,
    EDITED_MIGRATIONS_CHECK,
    FORMER_MIGRATION_VERSION,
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

function parseMigrationName(path: string) {
    const name = posix.basename(path);
    const source =
        name === PRISMA_MIGRATION_FILE ? posix.basename(posix.dirname(path)) : posix.basename(path, SQL_EXTENSION);
    const version = MIGRATION_VERSION.exec(source)?.groups?.['version']?.replaceAll('_', '.');
    const former = FORMER_MIGRATION_VERSION.exec(source)?.groups?.['version']?.replaceAll('_', '.');
    return { version, former };
}

function listVersionFindings(migrations: Migration[]): CheckFinding[] {
    const findings: CheckFinding[] = [];
    const seen = new Map<string, string>();
    for (const migration of migrations) {
        if (migration.version === '')
            findings.push({
                file: migration.path,
                line: 1,
                rule: MIGRATION_RULES.version,
                message: MISSING_VERSION_MESSAGE,
            });
        const identity = listVersionNumbers(migration.version).join('.');
        const earlier = seen.get(identity);
        if (earlier !== undefined && migration.version !== '')
            findings.push({
                file: migration.path,
                line: 1,
                rule: MIGRATION_RULES.duplicateVersion,
                message: `${earlier} already has the version ${migration.version}.`,
            });
        seen.set(identity, migration.name);
    }
    return findings;
}

async function readOrderedMigrations(
    session: MigrationSession,
    planned: PlannedCheck,
    paths: string[],
): Promise<MigrationRead> {
    const versions = paths.map((path) => {
        const { version = '', former } = parseMigrationName(path);
        return { path, version, former, parts: listVersionNumbers(version) };
    });
    const ambiguous = versions.flatMap(({ former, version, path }) =>
        former === undefined || former === version ? [] : [{ former, version, path }],
    );
    if (ambiguous.length > 0) {
        const committed = await readCommittedMigrations(session, planned);
        const findings = ambiguous
            .filter(({ path }) => committed.has(path))
            .map(({ path, former, version }) => ({
                file: path,
                line: 1,
                rule: MIGRATION_RULES.version,
                message: `The committed name used to sort as ${former}. It now reads as ${version}. Check the applied order before changing the migration history.`,
            }));
        if (findings.length > 0) return { migrations: [], findings, order: [] };
    }
    const migrations = await parseMigrations(
        session,
        versions.toSorted(
            (left, right) => compareMigrationVersions(left.parts, right.parts) || compareText(left.path, right.path),
        ),
    );
    return {
        migrations,
        order: listVersionFindings(migrations),
        findings: migrations.flatMap(({ path, error }) =>
            error === undefined
                ? []
                : [{ file: path, line: error.line, column: error.column, rule: SYNTAX_RULE, message: error.text }],
        ),
    };
}

export function listVersionNumbers(version: string): bigint[] {
    if (version === '') return [];
    const numbers = version.replaceAll('_', '.').split('.').map(BigInt);
    while (numbers.length > 1 && numbers.at(-1) === ZERO_VERSION_COMPONENT) numbers.pop();
    return numbers;
}

export async function readMigrations(session: MigrationSession, planned: PlannedCheck): Promise<MigrationRead> {
    const paths = listCheckedFiles(planned)
        .map(({ path }) => path)
        // A .down.sql file holds the rollback of a migration, which the checks leave alone.
        .filter((path) => path.endsWith(SQL_EXTENSION) && !path.endsWith(DOWN_MIGRATION_SUFFIX));
    if (paths.length === 0) return { migrations: [], findings: [], order: [] };
    // File buffers belong to a session. If an edit invalidates a buffer, discard that replay even
    // when the set of paths and the scope have stayed the same.
    const key = JSON.stringify([planned.scope.path, session.selection?.base, paths]);
    const entry = remember(session.cache, MIGRATIONS, key, (): MigrationSnapshot => ({}));
    if (
        entry.read === undefined ||
        paths.some((path, index) => session.cache.sources.get(path) !== entry.bytes?.[index])
    ) {
        for (const path of paths) readTrackedText(session.cache, path);
        entry.bytes = paths.map((path) => session.cache.sources.get(path));
        entry.read = readOrderedMigrations(session, planned, paths);
    }
    return entry.read;
}

/**
A repository test run can read helpers in a child scope. Its migrations still have exactly
the boundaries of the owner's scoped migration checks.
*/
export function selectMigrationFiles(planned: PlannedCheck, scope: Scope, scopes: readonly Scope[]): PlannedCheck {
    const configuration = scope.configurations.find(({ name }) => name === 'postgres');
    const check = configuration?.checks.find(({ id }) => id === MIGRATION_ORDER_CHECK);
    if (check === undefined || configuration === undefined)
        throw new Error(`Missing PostgreSQL configuration for ${scope.path}.`);
    const input = { ...planned, scope, configuration, check, children: listNestedScopePaths(scopes, scope.path) };
    return { ...input, files: listCheckedFiles(input) };
}

export function selectMigrationReporter(
    active: readonly PlannedCheck[],
    scopePath: string,
    issue: 'syntax' | 'version',
): string {
    const readers = active.filter(
        ({ check, scope }) =>
            scope.path === scopePath &&
            check.command === undefined &&
            check.files?.paths.includes(POSTGRES_MIGRATIONS_PATH) === true,
    );
    if (readers.some(({ check }) => check.id === MIGRATION_ORDER_CHECK)) return MIGRATION_ORDER_CHECK;
    const reporter = readers.find(({ check }) => issue === 'syntax' || DEPENDENCY_CHECKS.has(check.id));
    return reporter?.check.id ?? TEST_DEPENDENCIES_CHECK;
}

/**
Each scope reports an invalid input once. The plan order decides who reports it, independently of
when a check finishes. The other checks cannot infer a complete schema from the remaining statements.
*/
export function guardMigrationChecks(
    checks: Readonly<Record<string, MigrationCheck>>,
): Readonly<Record<string, CheckCode>> {
    const consumers: Record<string, CheckCode> = {};
    for (const [id, code] of Object.entries(checks)) {
        consumers[id] = {
            ...code,
            check: async (session, planned, options) => {
                const { findings, migrations, order } = await readMigrations(session, planned);
                const active = options.active ?? [planned];
                const reporter = selectMigrationReporter(active, planned.scope.path, 'syntax');
                if (findings.length > 0) {
                    if (reporter === id) return findings;
                    throw new CheckStop('skipped', `${MIGRATION_SKIP} ${reporter} reports where.`);
                }
                if (order.length > 0 && DEPENDENCY_CHECKS.has(id)) {
                    const owner = selectMigrationReporter(active, planned.scope.path, 'version');
                    if (owner === id) return order;
                    throw new CheckStop('skipped', `The migration order is unclear. ${owner} reports where.`);
                }
                const result = await code.check(session, planned, options);
                if (reporter !== id) return result;
                const { issues } = buildDatabaseSchema(migrations, session.cache);
                return [...result, ...issues];
            },
        };
    }
    return consumers;
}

export async function readParsedMigrations(session: Session, planned: PlannedCheck): Promise<Migration[]> {
    const { migrations, findings } = await readMigrations(session, planned);
    if (findings.length > 0) throw new CheckStop('skipped', MIGRATION_SKIP);
    return migrations;
}

export function compareMigrationVersions(first: bigint[], second: bigint[]): number {
    for (let index = 0; index < Math.max(first.length, second.length); index += 1) {
        const before = first[index] ?? ZERO_VERSION_COMPONENT;
        const after = second[index] ?? ZERO_VERSION_COMPONENT;
        if (before !== after) return before < after ? -1 : 1;
    }
    return 0;
}

export function selectFrozenMigrations(paths: string[], through: string): Set<string> {
    if (through === FROZEN_NONE) return new Set();
    const cutoff = FROZEN_VERSION.exec(through)?.groups?.['version'];
    const cutoffNumbers = cutoff === undefined ? [] : listVersionNumbers(cutoff);
    return new Set(
        paths.filter((path) => {
            const { version } = parseMigrationName(path);
            return (
                through === FROZEN_ALL ||
                (version !== undefined &&
                    cutoff !== undefined &&
                    compareMigrationVersions(listVersionNumbers(version), cutoffNumbers) <= 0)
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
The cutoff governs historical style findings. A fixer must also preserve the forward text of every
migration in the base revision and HEAD, even if the cutoff is none. Separate rollback files and SQL
outside the configured migration folder have no forward text.
*/
export async function listProtectedMigrations(session: MigrationSession, planned: PlannedCheck): Promise<Set<string>> {
    const configuration = planned.scope.configurations.find(({ name }) => name === 'postgres');
    const check = configuration?.checks.find(({ id }) => id === EDITED_MIGRATIONS_CHECK);
    if (configuration === undefined || check === undefined) return new Set();
    const migrations = { ...planned, configuration, check };
    const paths = listCheckedFiles(migrations)
        .map(({ path }) => path)
        .filter((path) => !path.endsWith(DOWN_MIGRATION_SUFFIX));
    if (paths.length === 0) return new Set();
    const frozen = selectFrozenMigrations(paths, getTable(planned.scope.settings, 'postgres').frozen_through);
    const committed = await readCommittedMigrations(session, migrations);
    const head =
        session.selection?.base === undefined
            ? committed
            : await readCommittedMigrations({ ...session, selection: undefined }, migrations);
    return new Set(paths.filter((path) => frozen.has(path) || committed.has(path) || head.has(path)));
}

const COMMITTED_MIGRATIONS = Symbol('committed migrations');

/**
Read the text of every migration of the scope in the base revision, also of a migration that the change deletes or
renames. The test of the files that the check reads selects the paths, as it selects the planned migrations, so the
checks of a scope with the same files table share one read.
*/
export async function readCommittedMigrations(
    session: MigrationSession,
    planned: PlannedCheck,
): Promise<Map<string, string>> {
    const revision = session.selection?.base ?? 'HEAD';
    const commit = revision === 'HEAD' ? await readHead(session.root, session.cancelSignal) : revision;
    if (commit === undefined) return new Map<string, string>();
    const key = JSON.stringify([
        commit,
        planned.check.files ?? planned.configuration?.files,
        planned.scope.path,
        planned.children,
        getTable(planned.scope.settings, 'postgres').migrations_folder,
    ]);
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
