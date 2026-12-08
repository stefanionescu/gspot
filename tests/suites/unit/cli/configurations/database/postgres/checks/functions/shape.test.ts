import { test, expect } from 'bun:test';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

import {
    SHAPE_CASES,
    SHAPE_PASSES,
    IMMEDIATE_RETURN_FINDING,
} from '#tests/config/configurations/database/postgres/functions.ts';

const SETTINGS = buildSandboxSettings(['postgres'], { level: 'all' });

test.each([...SHAPE_CASES])(
    'function-shape reports $rule and passes the fixed function',
    async ({ rule, line, sql, fixed }) => {
        await using sandbox = await createGitSandbox({ 'gspot.toml': SETTINGS, 'migrations/1_shape.sql': sql });
        const findings = await runSandboxCheck(sandbox.path, 'postgres/function-shape');
        expect(findings.map((finding) => ({ line: finding.line, rule: finding.rule }))).toStrictEqual([{ line, rule }]);
        await using corrected = await createGitSandbox({ 'gspot.toml': SETTINGS, 'migrations/1_shape.sql': fixed });
        expect(await runSandboxCheck(corrected.path, 'postgres/function-shape')).toStrictEqual([]);
    },
);

test('function-shape gives the key of the function as the fingerprint, and starts the message with it', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': SETTINGS,
        'migrations/1_shape.sql': SHAPE_CASES[0].sql,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/function-shape');
    expect(findings.map(({ fingerprint, message }) => ({ fingerprint, message }))).toStrictEqual([
        IMMEDIATE_RETURN_FINDING,
    ]);
});

test.each([...SHAPE_PASSES])('function-shape passes $name', async ({ sql }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': SETTINGS, 'migrations/1_shape.sql': sql });
    expect(await runSandboxCheck(sandbox.path, 'postgres/function-shape')).toStrictEqual([]);
});
