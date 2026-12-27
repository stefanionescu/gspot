import { test, expect } from 'bun:test';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

import {
    KEY_RENAMES,
    ORDERS_WITHOUT_NAMES,
    SUGGESTED_NAME_SAMPLE,
    CONSTRAINT_NAME_CASES,
} from '#tests/config/configurations/database/postgres/constraint-names.ts';

test.each([...CONSTRAINT_NAME_CASES])('constraint-names with $name', async ({ files, findings }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all' }),
        ...files,
    });
    const reported = await runSandboxCheck(sandbox.path, 'postgres/constraint-names');
    expect(reported.map(({ line, column, rule }) => ({ line, column, rule }))).toStrictEqual([...findings]);
});

test('constraint-names suggests the name of each kind in its message', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all' }),
        ...SUGGESTED_NAME_SAMPLE.files,
    });
    const reported = await runSandboxCheck(sandbox.path, 'postgres/constraint-names');
    expect(reported.map(({ message }) => message)).toStrictEqual([...SUGGESTED_NAME_SAMPLE.messages]);
});

test('constraint-names skips the frozen migrations', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], {
            level: 'all',
            tables: '[postgres]\nfrozen_through = "1"\n',
        }),
        ...ORDERS_WITHOUT_NAMES.files,
    });
    expect(await runSandboxCheck(sandbox.path, 'postgres/constraint-names')).toStrictEqual([]);
});

test('constraint-names reports a bad rename after the cutoff even when a later rename corrects it', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], {
            level: 'all',
            tables: '[postgres]\nfrozen_through = "1"\n',
        }),
        ...KEY_RENAMES.files,
    });
    const reported = await runSandboxCheck(sandbox.path, 'postgres/constraint-names');
    expect(reported.map(({ line, rule }) => ({ line, rule }))).toStrictEqual([...KEY_RENAMES.findings]);
});
