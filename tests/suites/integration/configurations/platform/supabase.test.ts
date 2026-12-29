import { test, expect } from 'bun:test';
import { spawnGspot } from '#tests/setup/cli/commands.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { createSqlSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { SQL_FILES, SQL_FAILURES } from '#tests/config/setup/sandboxes.ts';
import { assertCheckSample, runCheckOnChanges } from '#tests/setup/cli/samples.ts';
import { SUPABASE_CASES, SUPABASE_SANDBOX } from '#tests/config/integration/sql.ts';

const installedSandbox = createSharedSandbox(SUPABASE_SANDBOX);

test.each([...SUPABASE_CASES])('$check reports $expected.file and passes after the fix', async (sample) => {
    await assertCheckSample(installedSandbox(), sample, runCheckOnChanges);
});

test('a database hook reports the key in JSON and text, then passes with only the URI repaired', async () => {
    const { check, file, text, line, column, rule } = SQL_FAILURES[2];
    const hidden = 'never-print-this';
    const broken = text.replace('postgres/', () => `user:${hidden}@postgres/`);
    await using sandbox = await createSqlSandbox({ [file]: broken });
    const commandArguments = ['check', '--only', check];
    const printed = await spawnGspot(sandbox.path, commandArguments);
    expect(printed.code).toBe(1);
    expect(printed.stdout).toContain(`${file}:${String(line)}:${String(column)}`);
    expect(printed.stdout).toContain(rule);
    expect(printed.stdout + printed.stderr).not.toContain(hidden);
    const json = await spawnGspot(sandbox.path, [...commandArguments, '--json']);
    expect(json.code).toBe(1);
    expect(json.stdout + json.stderr).not.toContain(hidden);
    const expected = { file, line, column, rule };
    const corrected = { files: { [file]: SQL_FILES[file] } };
    await assertCheckSample(
        { root: sandbox.path, run: spawnGspot },
        { check, files: { [file]: broken }, expected, corrected, noFiles: ['tests'] },
        runCheckOnChanges,
    );
});
