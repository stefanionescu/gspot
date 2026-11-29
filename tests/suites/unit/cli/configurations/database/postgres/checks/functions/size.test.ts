import { test, expect } from 'bun:test';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

import {
    SMALL_SETTLE_SQL,
    FUNCTION_SIZE_SQL,
    TWO_STATEMENT_SQL,
    FUNCTION_SIZE_LIMITS,
    FUNCTION_SIZE_FINDINGS,
} from '#tests/config/configurations/database/postgres/functions.ts';

test('function-size reports each limit that a PL/pgSQL function passes', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all', tables: FUNCTION_SIZE_LIMITS }),
        'migrations/1_settle.sql': FUNCTION_SIZE_SQL,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/function-size');
    expect(findings.map(({ line, rule, message }) => ({ line, rule, message }))).toStrictEqual([
        ...FUNCTION_SIZE_FINDINGS,
    ]);
});

test('function-size counts the statements of a SQL function', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], {
            level: 'all',
            tables: '[limits.sql]\nmax_function_statements = 1\n',
        }),
        'migrations/1_pair.sql': TWO_STATEMENT_SQL,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/function-size');
    expect(findings.map(({ file, rule }) => ({ file, rule }))).toStrictEqual([
        { file: 'migrations/1_pair.sql', rule: 'function-statements' },
    ]);
});

test('function-size reads only the final definition of a function, which keeps its parameters', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all', tables: FUNCTION_SIZE_LIMITS }),
        'migrations/1_settle.sql': FUNCTION_SIZE_SQL,
        'migrations/2_settle.sql': SMALL_SETTLE_SQL,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/function-size');
    expect(findings.map(({ file, rule }) => ({ file, rule }))).toStrictEqual([
        { file: 'migrations/2_settle.sql', rule: 'function-parameters' },
    ]);
});

test('function-size leaves out a function whose last definition sits in a frozen migration', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], {
            level: 'all',
            tables: `[postgres]\nfrozen_through = "1"\n${FUNCTION_SIZE_LIMITS}`,
        }),
        'migrations/1_settle.sql': FUNCTION_SIZE_SQL,
    });
    expect(await runSandboxCheck(sandbox.path, 'postgres/function-size')).toStrictEqual([]);
});
