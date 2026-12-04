import { existsSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { DOCKER_DAEMON_NOTE } from '#cli/config/tools/programs.ts';
import { buildProcessResult } from '#tests/setup/system/processes.ts';
import { prepareSupabaseStaleTypes } from '#tests/setup/cli/checks.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

const DATABASE_SCHEMAS = ['public', 'private', 'audit'] as const;

const SUPABASE_TYPES_OUTPUT = 'export type Database = { public: { Tables: {} } };\n';

test('Supabase passes every configured schema as its own --schema in a scope', async () => {
    const scope = 'apps/api';
    await using sandbox = await createGitSandbox({});
    using supabase = await prepareSupabaseStaleTypes(
        sandbox.path,
        { gen: buildProcessResult({ stdout: SUPABASE_TYPES_OUTPUT }) },
        { scope, schemas: DATABASE_SCHEMAS, typesText: SUPABASE_TYPES_OUTPUT },
    );
    expect(await supabase.runCheck()).toMatchObject({ status: 'passed', findings: [] });
    const calls = supabase.calls.mock.calls;
    expect(calls.map(([command]) => command.slice(1))).toStrictEqual([
        ['gen', 'types', 'typescript', '--local', ...DATABASE_SCHEMAS.flatMap((schema) => ['--schema', schema])],
    ]);
    expect(existsSync(calls[0]![1].cwd)).toBe(false);
});

test('a stopped Docker daemon names Docker before Supabase runs', async () => {
    await using sandbox = await createGitSandbox({});
    using supabase = await prepareSupabaseStaleTypes(sandbox.path, {
        info: buildProcessResult({ code: 1, stderr: 'Cannot connect to the Docker daemon.\n' }),
    });
    expect(await supabase.runCheck()).toMatchObject({ status: 'missing', note: DOCKER_DAEMON_NOTE });
    expect(supabase.calls).not.toHaveBeenCalled();
});
