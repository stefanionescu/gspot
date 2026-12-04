import { spyOn, type Mock } from 'bun:test';
import { getTool } from '#cli/manifests/tools.ts';
import type { Session } from '#cli/types/tools.ts';
import { openSession } from '#cli/engine/session.ts';
import { joinScope } from '#cli/repository/scopes.ts';
import { planChecks } from '#cli/engine/plan/checks.ts';
import type { SpawnResult } from '#cli/types/system.ts';
import * as environment from '#cli/system/environment.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { ROOT_LABEL } from '#tests/config/setup/programs.ts';
import type { runProcess } from '#cli/system/processes/run.ts';
import { fakeToolExecutables } from '#tests/setup/cli/tools.ts';
import { SWIFT_PACKAGE } from '#tests/config/setup/languages.ts';
import { linkGrammars } from '#tests/setup/runner/run-folder.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import type { Finding, CheckResult } from '#cli/types/engine/run.ts';
import { buildProcessResult } from '#tests/setup/system/processes.ts';
import { overrideEnvironment } from '#tests/setup/system/environment.ts';
import type { NamingSettings } from '#cli/types/configurations/naming.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import type { PlannedCheck, RunSelection } from '#cli/types/engine/plan.ts';
import { CHECK_CODE, selectCheckCode } from '#cli/configurations/registry.ts';
import { buildRunOptions, createRunResources } from '#tests/setup/cli/run.ts';
import { readNamingSettings } from '#cli/configurations/general/naming/checks/settings.ts';
import { testdir, createFileTree, type DirectoryJSON, type TestdirResult } from 'testdirs';
import { runChecks, runCheckCode, runBuiltInCheck, buildCheckSession } from '#cli/engine/run/checks.ts';

export async function redirectCacheFolder(): Promise<AsyncDisposableStack> {
    await using resources = new AsyncDisposableStack();
    const cache = resources.use(await testdir());
    await linkGrammars(cache.path);
    resources.use(overrideEnvironment({ XDG_CACHE_HOME: cache.path }));
    return resources.move();
}

export function planSandboxCheck(
    session: Session,
    checkId: string,
    options: { scope?: string; paths?: string[] } = {},
): PlannedCheck {
    const path = options.scope ?? '';
    const planned = planChecks(session, { stage: 'any', only: [checkId], paths: options.paths, keepLevelOff: true });
    const named = planned.find(({ scope }) => scope.path === path);
    const selected = options.scope === undefined ? (named ?? planned[0]) : named;
    if (selected === undefined)
        throw new Error(`The sandbox selects no check called ${checkId} at ${path || ROOT_LABEL}.`);
    return selected;
}

export function planFixer(session: Session, fix: readonly string[]): PlannedCheck {
    const planned = planSandboxCheck(session, 'sandbox/fixer');
    return { ...planned, check: { ...planned.check, fix: [...fix] } };
}

export async function prepareSwiftCheck(
    sandbox: TestdirResult,
    checkId: string,
    files: DirectoryJSON = {},
): Promise<AsyncDisposable & { session: Session; planned: PlannedCheck }> {
    await using resources = new AsyncDisposableStack();
    resources.use(spyOn(environment, 'readHost').mockReturnValue({ platform: 'macos', arch: process.arch }));
    resources.use(
        fakeToolExecutables(
            readConfigurations()
                .values()
                .flatMap((configuration) => configuration.tools)
                .toArray(),
        ),
    );
    resources.use(await redirectCacheFolder());
    await createFileTree(sandbox.path, {
        'Package.swift': SWIFT_PACKAGE,
        'gspot.toml': buildSandboxSettings(['swift']),
        ...files,
    });
    const session = await openSession(sandbox.path, { resources: resources.use(createRunResources()) });
    return Object.assign(resources.move(), { session, planned: planSandboxCheck(session, checkId) });
}

export async function runSandboxCheck(
    root: string,
    checkId: string,
    options: { scope?: string; paths?: string[] } = {},
): Promise<readonly Finding[]> {
    using resources = createRunResources();
    const session = await openSession(root, { resources });
    const planned = planSandboxCheck(session, checkId, options);
    const result = await runCheckCode(
        buildCheckSession(session, CHECK_GENERATION),
        planned,
        selectCheckCode(planned.check),
        {},
    );
    // A check that did not run holds no finding, so a test that expects none passes without running it.
    if (result.status !== 'passed' && result.status !== 'failed')
        throw new Error(`${checkId} ended with the status ${result.status}: ${result.note ?? 'no note'}`);
    return result.findings;
}

export async function openFakeToolSession(
    root: string,
    toolNames: string[],
    resources: Pick<DisposableStack, 'use'>,
): Promise<Session> {
    const session = await openSession(root, { resources: resources.use(createRunResources()) });
    resources.use(fakeToolExecutables(toolNames.map((name) => getTool(readConfigurations().values(), name))));
    return session;
}

/**
Write the settings of supabase/stale-types, and its types file when the options hold its text. Answer each `docker` and
`supabase` call by its subcommand, such as `info` or `gen`. A subcommand with no answer exits 0.
*/
export async function prepareSupabaseStaleTypes(
    root: string,
    answers: Record<string, SpawnResult>,
    options: { scope?: string; schemas?: readonly string[]; typesText?: string } = {},
): Promise<Disposable & { calls: Mock<typeof runProcess>; runCheck: () => Promise<CheckResult> }> {
    using resources = new DisposableStack();
    const { scope = '', schemas, typesText } = options;
    const schemasLine = schemas === undefined ? '' : `schemas = ${JSON.stringify(schemas)}\n`;
    await createFileTree(root, {
        'gspot.toml': buildSandboxSettings(['supabase'], {
            scopes: scope === '' ? [] : [{ path: scope, configurations: ['supabase'] }],
            tables: `[${scope === '' ? '' : 'scope.'}supabase]\ntypes_file = "database.ts"\n${schemasLine}`,
        }),
        [joinScope(scope, 'supabase/config.toml')]: 'project_id = "types-sample"\n',
        ...(typesText !== undefined && { [joinScope(scope, 'database.ts')]: typesText }),
    });
    const answer = ([, subcommand = '']: readonly string[]) =>
        Promise.resolve(answers[subcommand] ?? buildProcessResult());
    resources.use(fakeCommands('docker', answer));
    const calls = resources.use(fakeCommands('supabase', answer));
    const owned = resources.move();
    const runCheck = async () => {
        const session = await openFakeToolSession(root, ['supabase', 'docker'], owned);
        const result = await runChecks(session, buildRunOptions({ only: ['supabase/stale-types'] }));
        return result.report.checks.find((check) => check.scope === scope)!;
    };
    return Object.assign(owned, { calls, runCheck });
}

export function getBuiltInCheck(
    checkId: string,
    selection?: RunSelection,
): (session: Session, planned: PlannedCheck) => Promise<Finding[]> {
    const check = CHECK_CODE[checkId]?.check;
    if (check === undefined) throw new Error(`${checkId} has no built-in check.`);
    return async (session, planned) => {
        const result = await runBuiltInCheck(
            check,
            buildCheckSession(session, CHECK_GENERATION, selection),
            planned,
            {},
        );
        return [...result.findings];
    };
}

export async function buildScopeNamingSettings(text: string, scopePath = ''): Promise<NamingSettings> {
    await using sandbox = await createGitSandbox({
        'gspot.toml': text,
        ...(scopePath !== '' && { [`${scopePath}/.keep`]: '' }),
    });
    const session = await openSession(sandbox.path);
    const scope = session.scopes.find(({ path }) => path === scopePath);
    if (scope === undefined) throw new Error(`The settings declare no scope at ${scopePath}.`);
    return readNamingSettings(session.settings, scope);
}
