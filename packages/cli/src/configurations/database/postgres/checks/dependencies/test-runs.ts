import { posix } from 'node:path';
import { CheckStop } from '#cli/system/errors.ts';
import { getTable } from '#cli/settings/tables.ts';
import { GLOB_EXCLUSION } from '#cli/config/system.ts';
import { compareText } from '#cli/system/text/order.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import { listWrittenScopes } from '#cli/settings/scopes.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import { listCheckedFiles } from '#cli/engine/plan/files.ts';
import { readTrackedText } from '#cli/system/files/reads.ts';
import type { KeyPath } from '#cli/types/parsers/formats.ts';
import { mapSqlSource } from '#cli/parsers/code/sql/values.ts';
import { listSqlTokens } from '#cli/parsers/code/sql/tokens.ts';
import { listNestedScopePaths } from '#cli/repository/scopes.ts';
import { isInFolder, isOutsideRoot } from '#cli/system/paths.ts';
import { parseSqlFile } from '#cli/parsers/code/sql/statements.ts';
import { findWrittenSetting } from '#cli/settings/values/written.ts';
import type { SqlSource, SqlOrigin } from '#cli/types/parsers/sql.ts';
import type { Scope, WrittenScopeTable } from '#cli/types/settings.ts';
import { findSettingLine, readSettingsSyntax } from '#cli/settings/toml/text.ts';
import { formatSite } from '#cli/configurations/database/postgres/checks/dependencies/lookup.ts';
import { checkTestScript } from '#cli/configurations/database/postgres/checks/dependencies/replay.ts';
import { listUnmatchedPathSources } from '#cli/configurations/general/gspot/checks/unmatched-paths.ts';
import { getDependencyStep } from '#cli/configurations/database/postgres/checks/dependencies/bodies.ts';
import { SYMLINK_TAG, SYMLINK_MODE, GITLINK_MODE, SETTINGS_FILE } from '#cli/config/repository/files.ts';
import { readMigrations, getMigrationIssue } from '#cli/configurations/database/postgres/checks/migrations.ts';
import { buildDependencyAnalysis } from '#cli/configurations/database/postgres/checks/dependencies/migrations.ts';
import { MIGRATION_ORDER_CHECK, TEST_DEPENDENCIES_CHECK } from '#cli/config/configurations/postgres/migrations.ts';

import type {
    CheckCode,
    CheckFinding,
    CheckSession,
    PlannedCheck,
    CheckRunOptions,
    BuiltInCheckResult,
} from '#cli/types/engine.ts';
import {
    SQL_INCLUDE,
    DEPENDENCY_RULES,
    SQL_RUNTIME_PATH,
    SQL_TEST_RUNS_KEY,
    DEPENDENCY_EXPLANATIONS,
} from '#cli/config/configurations/postgres/dependencies.ts';
import type {
    ScriptRun,
    SqlTestRun,
    IncludeSite,
    ScriptReader,
    DependencyStep,
    DependencyAnalysis,
} from '#cli/types/configurations/postgres/dependencies.ts';

/**
A repository test run can read helpers in a child scope. Its migrations still have exactly
the boundaries of the owner's scoped migration checks.
*/
function selectMigrationFiles(planned: PlannedCheck, scope: Scope, scopes: readonly Scope[]): PlannedCheck {
    const configuration = scope.configurations.find(({ name }) => name === 'postgres');
    const check = configuration?.checks.find(({ id }) => id === MIGRATION_ORDER_CHECK);
    if (check === undefined || configuration === undefined)
        throw new Error(`Missing PostgreSQL configuration for ${scope.path}.`);
    const input = { ...planned, scope, configuration, check, children: listNestedScopePaths(scopes, scope.path) };
    return { ...input, files: listCheckedFiles(input) };
}

function listReadablePaths(session: CheckSession, planned: PlannedCheck): Set<string> {
    const tracked = new Set(
        session.repository.index
            .filter((entry) => entry.stage === 0 && entry.mode !== SYMLINK_MODE && entry.mode !== GITLINK_MODE)
            .map((entry) => entry.path),
    );
    return new Set(
        planned.files
            .filter((file) => tracked.has(file.path) && file.kind === 'source' && !file.tags.includes(SYMLINK_TAG))
            .map((file) => file.path),
    );
}

function reportSelector(reader: ScriptReader, run: ScriptRun, selectorPath: KeyPath, path: string): void {
    run.ready = false;
    const keyPath = [...run.keyPath, ...selectorPath];
    if (reader.unmatched.has(JSON.stringify(keyPath))) return;
    const line = findSettingLine(reader.syntax, keyPath);
    const message = `SQL test run ${run.name} needs a tracked, readable source file for ${path}. Check the path, file type and exclusions.`;
    reader.findings.push({ rule: DEPENDENCY_RULES.input, file: SETTINGS_FILE, line, message });
}

function selectRun(reader: ScriptReader, settings: SqlTestRun, keyPath: KeyPath): ScriptRun {
    const { name, setup, files = [] } = settings;
    const run: ScriptRun = { name, setup, ready: true, keyPath, cases: [] };
    for (const [index, path] of setup.entries()) {
        if (!reader.readable.has(path)) reportSelector(reader, run, ['setup', index], path);
    }
    const paths = [...reader.readable].filter((path) => isInFolder(path, reader.scope.path));
    for (const [index, pattern] of files.entries()) {
        const isMatch = buildPathMatcher([pattern.replace(GLOB_EXCLUSION, '')]);
        if (!paths.some((path) => isMatch(path))) reportSelector(reader, run, ['files', index], pattern);
    }
    if (files.length > 0) run.cases = paths.filter(buildPathMatcher(files)).toSorted(compareText);
    return run;
}

function reportInclude(reader: ScriptReader, origin: SqlOrigin, rule: string, detail: string): void {
    const via = origin.via ?? [];
    const message = via.length === 0 ? detail : `${detail} Included from ${via.join(' → ')}.`;
    reader.findings.push({ file: origin.file, ...getPosition(origin.text, origin.offset), rule, message });
}

function* listIncludes(source: SqlSource) {
    for (const word of listSqlTokens(source.text)) {
        if (word.kind !== 'command') continue;
        const command = source.text.slice(word.start, word.end).trimEnd();
        const match = SQL_INCLUDE.exec(command);
        if (match !== null) yield { file: match.groups?.['path'] ?? '', origin: source.origin(word.start) };
    }
}

function isReadableInclude(reader: ScriptReader, text: string, path: string): boolean {
    if (posix.isAbsolute(text) || isOutsideRoot(path)) return false;
    if (!isInFolder(path, reader.scope.path)) return false;
    return reader.readable.has(path);
}

function getIncludePath(reader: ScriptReader, site: IncludeSite, stack: IncludeSite[]): string | undefined {
    const { file, origin } = site;
    const text = file.startsWith("'") && file.endsWith("'") ? file.slice(1, -1).replaceAll("''", "'") : file;
    if (SQL_RUNTIME_PATH.test(text)) {
        reportInclude(reader, origin, DEPENDENCY_RULES.evidence, 'Check which SQL file the runtime include selects.');
        return undefined;
    }
    const path = posix.join(posix.dirname(origin.file), text);
    if (!isReadableInclude(reader, text, path)) {
        reportInclude(
            reader,
            origin,
            DEPENDENCY_RULES.include,
            `The include needs a tracked source file inside this scope. Check ${text || 'the missing path'}.`,
        );
        return undefined;
    }
    if (path === origin.file || stack.some((parent) => parent.origin.file === path)) {
        reportInclude(
            reader,
            origin,
            DEPENDENCY_RULES.includeCycle,
            `The include returns to ${path} while it is still open.`,
        );
        return undefined;
    }
    return path;
}

// psql reads a relative include at the command, before the next SQL statement.
// Completed includes leave the stack, so a later repeat remains observable.
async function readTestStatements(reader: ScriptReader, file: string, stack: IncludeSite[]): Promise<DependencyStep[]> {
    const { session } = reader;
    session.cancelSignal?.throwIfAborted();
    reader.sources.add(file);
    const text = readTrackedText(session.cache, file);
    const via = stack.map(({ origin: { file: path, text: sql, offset } }) =>
        formatSite({ file: path, text: sql, offset }),
    );
    const origin = (offset: number): SqlOrigin => {
        const site = { file, text, offset };
        if (via.length === 0) return site;
        return { ...site, via };
    };
    const parsed = await parseSqlFile(text, session.cache);
    if (parsed.error !== undefined) {
        const { line, column, text: message } = parsed.error;
        const route = via.length > 0 ? ` Included from ${via.join(' → ')}.` : '';
        reader.findings.push({ rule: DEPENDENCY_RULES.input, file, line, column, message: message + route });
        return [];
    }
    const source = mapSqlSource({ text, origin }, parsed);
    const statements = parsed.statements.map((statement) => getDependencyStep(source, statement));
    const steps: DependencyStep[] = [];
    let index = 0;
    for (const site of listIncludes(source)) {
        let statement = statements[index];
        while (statement !== undefined && statement.origin.offset < site.origin.offset) {
            steps.push(statement);
            statement = statements[++index];
        }
        const path = getIncludePath(reader, site, stack);
        if (path === undefined) continue;
        const included = await readTestStatements(reader, path, [...stack, site]);
        steps.push(...included);
    }
    steps.push(...statements.slice(index));
    return steps;
}

function addRunFindings(reader: ScriptReader, run: ScriptRun, findings: CheckFinding[]): void {
    for (const finding of findings)
        reader.findings.push({ ...finding, message: `SQL test run ${run.name}. ${finding.message}` });
}

async function checkTestRun(reader: ScriptReader, run: ScriptRun, application: DependencyAnalysis): Promise<void> {
    if (!run.ready) return;
    const steps: DependencyStep[] = [];
    const before = reader.findings.length;
    for (const file of run.setup) {
        const script = await readTestStatements(reader, file, []);
        steps.push(...script);
    }
    if (reader.findings.length !== before) return;
    const setup = await checkTestScript(reader.session, application, steps, 'setup');
    addRunFindings(reader, run, setup.findings);
    if (setup.blocked) return;
    for (const file of run.cases) {
        const count = reader.findings.length;
        const script = await readTestStatements(reader, file, []);
        if (reader.findings.length !== count) continue;
        const analysis = await checkTestScript(reader.session, setup, script, 'case');
        addRunFindings(reader, run, analysis.findings);
    }
}

async function checkOwner(
    reader: ScriptReader,
    entry: WrittenScopeTable,
    planned: PlannedCheck,
    active: readonly PlannedCheck[],
): Promise<string | undefined> {
    const { scope, session, findings } = reader;
    const settings = getTable(scope.settings, 'postgres').test_runs ?? [];
    const runs = settings.map((run, index) =>
        selectRun(reader, run, [...entry.keyPath, 'postgres', 'test_runs', index]),
    );
    const input = selectMigrationFiles(planned, scope, session.scopes);
    const read = await readMigrations(session, input);
    for (const migration of read.migrations) reader.sources.add(migration.path);
    const issue = getMigrationIssue(read, active, scope.path, planned.check.id);
    if (issue !== undefined) {
        if (issue.reporter !== TEST_DEPENDENCIES_CHECK)
            return `SQL test runs in ${scope.path || 'the root'} need valid migrations. ${issue.reporter} reports where.`;
        findings.push(...issue.findings);
        return undefined;
    }
    const application = await buildDependencyAnalysis(session, scope, read.migrations);
    if (application.blocked)
        findings.push(...application.findings.filter((finding) => finding.rule === DEPENDENCY_RULES.input));
    else for (const run of runs) await checkTestRun(reader, run, application);
    return undefined;
}

function listUnmatchedSelectors(session: CheckSession, active: readonly PlannedCheck[]): Set<string> {
    const reports = active.some((row) => row.check.id === 'gspot/unmatched-paths')
        ? listUnmatchedPathSources(session)
        : [];
    const keys = reports.map((row) => JSON.stringify(row.keyPath));
    return new Set(keys);
}

async function checkTestDependencies(
    session: CheckSession,
    planned: PlannedCheck,
    options: CheckRunOptions,
): Promise<BuiltInCheckResult> {
    const active = options.active ?? [planned];
    const sources = new Set<string>();
    const readable = listReadablePaths(session, planned);
    const unmatched = listUnmatchedSelectors(session, active);
    const syntax = readSettingsSyntax(session.cache, session.settings.written);
    const findings: CheckFinding[] = [];
    const notes: string[] = [];
    let isChecked = false;
    const owners = listWrittenScopes(session.settings).filter(
        (entry) => findWrittenSetting(entry.table, SQL_TEST_RUNS_KEY) !== undefined,
    );
    for (const entry of owners) {
        const scope: Scope | undefined = session.scopes.find((each) => each.path === entry.scopePath);
        if (scope === undefined) throw new Error('A SQL run has no owning scope.');
        const reader = { session, scope, readable, sources, unmatched, syntax, findings };
        const note = await checkOwner(reader, entry, planned, active);
        if (note === undefined) isChecked = true;
        else notes.push(note);
    }
    if (!isChecked && notes.length > 0 && findings.length === 0) throw new CheckStop('skipped', notes.join(' '));
    return { findings, files: [...sources], notes };
}

export const POSTGRES_TEST_DEPENDENCIES_CHECKS: Readonly<Record<string, CheckCode>> = {
    [TEST_DEPENDENCIES_CHECK]: { check: checkTestDependencies, explanations: DEPENDENCY_EXPLANATIONS },
};
