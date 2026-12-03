import executables from 'which';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { createFileTree } from 'testdirs';
import { writeFile } from 'node:fs/promises';
import { test, spyOn, expect } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import { runChecks } from '#cli/engine/run/checks.ts';
import type { SpawnResult } from '#cli/types/system.ts';
import * as processes from '#cli/system/processes/run.ts';
import { buildRunOptions } from '#tests/setup/cli/run.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { fakeExecutableLookup } from '#tests/setup/system/fakes.ts';
import { buildProcessResult } from '#tests/setup/system/processes.ts';
import { writeProgramCommand } from '#tests/setup/system/programs.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { DOCKER_DAEMON_NOTE, SUPABASE_DATABASE_NOTE } from '#cli/config/tools/programs.ts';
import { STOPPED_DATABASE_STATUS } from '#tests/config/configurations/platform/supabase.ts';

const DATABASE_SCHEMAS = ['public', 'private', 'audit'] as const;

const SUPABASE_TYPES_OUTPUT = 'export type Database = { public: { Tables: {} } };\n';

/**
Answer each `docker` and `supabase` call by its subcommand, such as `info`, `status`, or `gen`, with exit code 0 for a
subcommand that has no answer. A canceled answer aborts the signal of the run, as Ctrl-C does.
*/
async function fakeSupabaseCalls(root: string, answers: Record<string, SpawnResult>, controller: AbortController) {
    using resources = new DisposableStack();
    const bin = await writeProgramCommand(root, 'bin/supabase', 'fakes/tool');
    await writeProgramCommand(root, 'bin/docker', 'fakes/tool');
    const supabase = executables.sync('supabase', { path: bin });
    const docker = executables.sync('docker', { path: bin });
    const versions = new Map([
        [supabase, '2.75.0\n'],
        [docker, 'Docker version 29.2.1\n'],
    ]);
    const requests: Array<{ commandArguments: string[]; cwd: string }> = [];
    const { runProcess: spawn } = processes;
    resources.use(
        fakeExecutableLookup((name) =>
            new Map([
                ['supabase', supabase],
                ['docker', docker],
            ]).get(name),
        ),
    );
    resources.use(
        spyOn(processes, 'runProcess').mockImplementation(async (commandArguments, options) => {
            const [program = '', subcommand = ''] = commandArguments;
            const version = versions.get(program);
            if (version === undefined) return spawn(commandArguments, options);
            if (commandArguments.at(-1) === '--version') return buildProcessResult({ stdout: version });
            if (program === supabase) requests.push({ commandArguments: commandArguments.slice(1), cwd: options.cwd });
            const answer = answers[subcommand] ?? buildProcessResult();
            if (answer.end === 'canceled') controller.abort(answer.code);
            return answer;
        }),
    );
    const owned = resources.move();
    return { requests, [Symbol.dispose]: owned.dispose.bind(owned) };
}

async function prepareSupabaseCheck(
    root: string,
    scopePath: string,
    answers: Record<string, SpawnResult>,
    schemas?: readonly string[],
) {
    const prefix = scopePath === '' ? '' : `${scopePath}/`;
    const schemasLine = schemas === undefined ? '' : `schemas = ${JSON.stringify(schemas)}\n`;
    await createFileTree(root, {
        'gspot.toml': buildSandboxSettings(['supabase'], {
            scopes: scopePath === '' ? [] : [{ path: scopePath, configurations: ['supabase'] }],
            tables: `[${scopePath === '' ? '' : 'scope.'}supabase]\ntypes_file = "database.ts"\n${schemasLine}`,
        }),
        [`${prefix}supabase/config.toml`]: 'project_id = "types-sample"\n',
    });
    const controller = new AbortController();
    const runStaleTypesCheck = async () => {
        const session = await openSession(root, { cancelSignal: controller.signal });
        const result = await runChecks(session, buildRunOptions({ only: ['supabase/stale-types'] }));
        return result.report.checks.find((check) => check.scope === scopePath)!;
    };
    const calls = await fakeSupabaseCalls(root, answers, controller);
    return { prefix, runCheck: runStaleTypesCheck, requests: calls.requests, [Symbol.dispose]: calls[Symbol.dispose] };
}

test('Supabase checks the local database, then passes every configured schema as its own --schema in a scope', async () => {
    const scope = 'apps/api';
    await using sandbox = await createGitSandbox({});
    using supabase = await prepareSupabaseCheck(
        sandbox.path,
        scope,
        { gen: buildProcessResult({ stdout: SUPABASE_TYPES_OUTPUT }) },
        DATABASE_SCHEMAS,
    );
    await writeFile(join(sandbox.path, supabase.prefix, 'database.ts'), SUPABASE_TYPES_OUTPUT);
    expect(await supabase.runCheck()).toMatchObject({ status: 'passed', findings: [] });
    const request = supabase.requests[1]!;
    expect(existsSync(request.cwd)).toBe(false);
    expect(supabase.requests).toStrictEqual([
        { commandArguments: ['status'], cwd: join(sandbox.path, scope) },
        {
            commandArguments: [
                'gen',
                'types',
                'typescript',
                '--local',
                ...DATABASE_SCHEMAS.flatMap((schema) => ['--schema', schema]),
            ],
            cwd: request.cwd,
        },
    ]);
});

test('a stopped local database leaves the types check missing with the fix, and generates no types', async () => {
    await using sandbox = await createGitSandbox({});
    using supabase = await prepareSupabaseCheck(sandbox.path, '', {
        status: buildProcessResult(STOPPED_DATABASE_STATUS),
    });
    expect(await supabase.runCheck()).toMatchObject({ status: 'missing', note: SUPABASE_DATABASE_NOTE });
    expect(supabase.requests.map(({ commandArguments }) => commandArguments)).toStrictEqual([['status']]);
});

test('a stopped Docker daemon names Docker before the local database is checked', async () => {
    await using sandbox = await createGitSandbox({});
    using supabase = await prepareSupabaseCheck(sandbox.path, '', {
        info: buildProcessResult({ code: 1, stderr: 'Cannot connect to the Docker daemon.\n' }),
    });
    expect(await supabase.runCheck()).toMatchObject({ status: 'missing', note: DOCKER_DAEMON_NOTE });
    expect(supabase.requests).toStrictEqual([]);
});

test('a canceled supabase status cancels the types check', async () => {
    await using sandbox = await createGitSandbox({});
    using supabase = await prepareSupabaseCheck(sandbox.path, '', {
        status: buildProcessResult({ end: 'canceled', code: 130 }),
    });
    expect(await supabase.runCheck()).toMatchObject({ status: 'canceled' });
    expect(supabase.requests.map(({ commandArguments }) => commandArguments)).toStrictEqual([['status']]);
});
