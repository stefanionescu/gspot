import { test, expect } from 'bun:test';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

import {
    SHAPE_CASES,
    SHAPE_PASSES,
    UNUSED_ARGUMENTS,
    PARAMETER_CONTROLS,
    IMMEDIATE_RETURN_FINDING,
} from '#tests/config/configurations/database/postgres/shape.ts';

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

test.each([...UNUSED_ARGUMENTS])(
    'checks unused input $name consistently with SQL naming',
    async ({ name, unused, badCase }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['postgres', 'naming'], { level: 'all' }),
            'migrations/1_value.sql': `CREATE FUNCTION app.value(${name} INT) RETURNS INT LANGUAGE plpgsql AS $$ BEGIN RETURN 1; END $$;\n`,
        });
        const shape = await runSandboxCheck(sandbox.path, 'postgres/function-shape');
        const naming = await runSandboxCheck(sandbox.path, 'naming/identifiers');
        expect(shape.map(({ rule }) => rule)).toStrictEqual(unused ? ['unused-parameter'] : []);
        expect(naming.map(({ rule }) => rule)).toStrictEqual(badCase ? ['case'] : []);
    },
);

test('used and SQL language inputs pass while table and output names keep their leading underscore', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres', 'naming'], { level: 'all' }),
        'migrations/1_value.sql': PARAMETER_CONTROLS,
    });
    expect(await runSandboxCheck(sandbox.path, 'postgres/function-shape')).toStrictEqual([]);
    const naming = await runSandboxCheck(sandbox.path, 'naming/identifiers');
    expect(naming.map(({ line, rule }) => [line, rule])).toStrictEqual([
        [1, 'case'],
        [8, 'case'],
    ]);
});
