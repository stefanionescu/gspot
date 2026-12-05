import { test, expect } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import { runChecks } from '#cli/engine/run/checks.ts';
import { buildRunOptions } from '#tests/setup/cli/run.ts';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

import {
    TOTAL_FUNCTION_SQL,
    TWICE_FUNCTION_SQL,
    DOUBLE_FUNCTION_SQL,
    TRIGGER_FUNCTION_SQL,
    FIVE_LINE_FUNCTION_SQL,
    THREE_LINE_FUNCTION_SQL,
} from '#tests/config/configurations/database/postgres/functions.ts';

const SETTINGS = buildSandboxSettings(['postgres'], { level: 'all' });

test('trivial-functions reports a short function that one place calls, and passes once a second place calls it', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': SETTINGS,
        'migrations/1_double.sql': `${DOUBLE_FUNCTION_SQL}${TOTAL_FUNCTION_SQL}`,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/trivial-functions');
    expect(findings.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual([
        { file: 'migrations/1_double.sql', line: 1, rule: 'trivial-function' },
    ]);
    await using called = await createGitSandbox({
        'gspot.toml': SETTINGS,
        'migrations/1_double.sql': `${DOUBLE_FUNCTION_SQL}${TOTAL_FUNCTION_SQL}`,
        'migrations/2_twice.sql': TWICE_FUNCTION_SQL,
    });
    expect(await runSandboxCheck(called.path, 'postgres/trivial-functions')).toStrictEqual([]);
});

test('trivial-functions counts a call from app code through rpc', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': SETTINGS,
        'migrations/1_double.sql': `${DOUBLE_FUNCTION_SQL}${TOTAL_FUNCTION_SQL}`,
        'app/client.ts': "export const doubled = await client.rpc('double', { p: 2 });\n",
    });
    expect(await runSandboxCheck(sandbox.path, 'postgres/trivial-functions')).toStrictEqual([]);
});

test('trivial-functions passes when a nested scope that does not select postgres holds a file that is not UTF-8', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], {
            level: 'all',
            tables: '[[scope]]\npath = "reports"\nremoved_configurations = { postgres = "The reports hold no migrations." }\n',
        }),
        'migrations/1_clamp.sql': FIVE_LINE_FUNCTION_SQL,
        'reports/totals.sql': Buffer.from("SELECT '\u{E9}';\n", 'latin1'),
    });
    const { report } = await runChecks(
        await openSession(sandbox.path),
        buildRunOptions({ only: ['postgres/trivial-functions'] }),
    );
    expect(report.checks.map(({ check, status }) => ({ check, status }))).toStrictEqual([
        { check: 'postgres/trivial-functions', status: 'passed' },
    ]);
});

test('trivial-functions passes a trigger function and a function in a frozen migration', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], {
            level: 'all',
            tables: '[postgres]\nfrozen_through = "1"\n',
        }),
        'migrations/1_double.sql': DOUBLE_FUNCTION_SQL,
        'migrations/2_touch.sql': TRIGGER_FUNCTION_SQL,
    });
    expect(await runSandboxCheck(sandbox.path, 'postgres/trivial-functions')).toStrictEqual([]);
});

test('trivial_function_lines sets how many code lines a trivial function may have', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': SETTINGS,
        'migrations/1_clamp.sql': FIVE_LINE_FUNCTION_SQL,
    });
    expect(await runSandboxCheck(sandbox.path, 'postgres/trivial-functions')).toStrictEqual([]);
    await using raised = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], {
            level: 'all',
            tables: '[limits.sql]\ntrivial_function_lines = 5\n',
        }),
        'migrations/1_clamp.sql': FIVE_LINE_FUNCTION_SQL,
    });
    const findings = await runSandboxCheck(raised.path, 'postgres/trivial-functions');
    expect(findings.map(({ rule, message }) => ({ rule, message }))).toStrictEqual([
        {
            rule: 'trivial-function',
            message:
                'app.clamp has 5 code lines, and one place calls it at most. Inline it into its caller, or record the API it serves with gspot ignore.',
        },
    ]);
});

test('trivial-functions counts BEGIN and END, so BEGIN, one statement, and END reach the default of 3 code lines', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': SETTINGS,
        'migrations/1_bump.sql': THREE_LINE_FUNCTION_SQL,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/trivial-functions');
    expect(findings.map(({ rule, message }) => ({ rule, message }))).toStrictEqual([
        {
            rule: 'trivial-function',
            message:
                'app.bump has 3 code lines, and one place calls it at most. Inline it into its caller, or record the API it serves with gspot ignore.',
        },
    ]);
});
