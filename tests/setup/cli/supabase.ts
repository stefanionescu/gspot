import type { Mock } from 'bun:test';
import { createFileTree } from 'testdirs';
import { openSession } from '#cli/engine/session.ts';
import type { CheckResult } from '#cli/types/engine.ts';
import type { SpawnResult } from '#cli/types/system.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { fakeToolExecutables } from '#tests/setup/cli/tools.ts';
import type { spawnProcess } from '#cli/system/processes/run.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';

/**
Write the settings of supabase/stale-types, and its types file when the options hold its text. Answer each `docker` and
`supabase` call by its subcommand, such as `info` or `gen`. A subcommand with no answer exits 0.
*/
export async function prepareSupabaseStaleTypes(
    root: string,
    answers: Record<string, SpawnResult>,
    options: { scope?: string; schemas?: readonly string[]; typesText?: string } = {},
): Promise<Disposable & { calls: Mock<typeof spawnProcess>; runCheck: () => Promise<CheckResult> }> {
    using resources = new DisposableStack();
    const { scope = '', schemas, typesText } = options;
    const scopePrefix = scope === '' ? '' : `${scope}/`;
    const schemasLine = schemas === undefined ? '' : `schemas = ${JSON.stringify(schemas)}\n`;
    await createFileTree(root, {
        'gspot.toml': buildSandboxSettings(['supabase'], {
            scopes: scope === '' ? [] : [{ path: scope, configurations: ['supabase'] }],
            tables: `[${scope === '' ? '' : 'scope.'}supabase]\ntypes_file = "database.ts"\n${schemasLine}`,
        }),
        [`${scopePrefix}supabase/config.toml`]: 'project_id = "types-sample"\n',
        ...(typesText !== undefined && { [`${scopePrefix}database.ts`]: typesText }),
    });
    resources.use(
        fakeCommands('docker', ([, subcommand = '']: readonly string[]) =>
            Promise.resolve(answers[subcommand] ?? { code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 }),
        ),
    );
    const calls = resources.use(
        fakeCommands('supabase', ([, subcommand = '']: readonly string[]) =>
            Promise.resolve(answers[subcommand] ?? { code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 }),
        ),
    );
    const owned = resources.move();
    const runCheck = async () => {
        const session = owned.use(await openSession(root));
        owned.use(fakeToolExecutables(['supabase', 'docker']));
        const { report } = await runSandboxChecks(session, { only: ['supabase/stale-types'] });
        return report.checks.find((check) => check.scope === scope)!;
    };
    return Object.assign(owned, { calls, runCheck });
}
