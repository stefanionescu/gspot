import { test, expect } from 'bun:test';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

import {
    STANDARD_BODIES,
    BUMP_FUNCTION_SQL,
    TWO_STATEMENT_SQL,
    CLAMP_FUNCTION_SQL,
    TOTAL_FUNCTION_SQL,
    TWICE_FUNCTION_SQL,
    DOUBLE_FUNCTION_SQL,
    TRIGGER_FUNCTION_SQL,
    CLAMP_FINDING_MESSAGE,
    SHORT_FUNCTION_FINDINGS,
    UNCOUNTED_FUNCTIONS_SQL,
    COUNTED_FUNCTION_MESSAGES,
} from '#tests/config/configurations/database/postgres/functions.ts';

const SETTINGS = buildSandboxSettings(['postgres'], { level: 'all' });

test('trivial-functions reports each short function, whatever calls it or is granted on it', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': SETTINGS,
        'migrations/1_double.sql': `${DOUBLE_FUNCTION_SQL}${TOTAL_FUNCTION_SQL}`,
        'migrations/2_twice.sql': TWICE_FUNCTION_SQL,
        'app/client.ts': "export const doubled = await client.rpc('double', { p: 2 });\n",
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/trivial-functions');
    expect(
        findings.map(({ line, rule, fingerprint, message }) => ({ line, rule, fingerprint, message })),
    ).toStrictEqual(SHORT_FUNCTION_FINDINGS.map((finding) => ({ ...finding, rule: 'trivial-function' })));
});

test('trivial-functions skips both kinds of trigger and frozen functions but reports equally short helpers', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], {
            level: 'all',
            tables: '[postgres]\nfrozen_through = "1"\n',
        }),
        'migrations/1_double.sql': DOUBLE_FUNCTION_SQL,
        'migrations/2_touch.sql': TRIGGER_FUNCTION_SQL,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/trivial-functions');
    expect(findings.map(({ file, line, fingerprint }) => ({ file, line, fingerprint }))).toStrictEqual([
        { file: 'migrations/2_touch.sql', line: 6, fingerprint: 'app.value()' },
        { file: 'migrations/2_touch.sql', line: 7, fingerprint: 'app.other()' },
    ]);
});

test('limits.sql.trivial_function_statements sets how many statements a trivial function may have', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': SETTINGS,
        'migrations/1_clamp.sql': CLAMP_FUNCTION_SQL,
    });
    expect(await runSandboxCheck(sandbox.path, 'postgres/trivial-functions')).toStrictEqual([]);
    await using raised = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], {
            level: 'all',
            tables: '[limits.sql]\ntrivial_function_statements = 3\n',
        }),
        'migrations/1_clamp.sql': CLAMP_FUNCTION_SQL,
    });
    const findings = await runSandboxCheck(raised.path, 'postgres/trivial-functions');
    expect(findings.map(({ message }) => message)).toStrictEqual([CLAMP_FINDING_MESSAGE]);
});

test('trivial-functions counts the statements between BEGIN and END, and each statement of a SQL body', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': SETTINGS,
        'migrations/1_bump.sql': BUMP_FUNCTION_SQL,
        'migrations/2_pair.sql': TWO_STATEMENT_SQL,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/trivial-functions');
    expect(findings.map(({ message }) => message)).toStrictEqual([...COUNTED_FUNCTION_MESSAGES]);
});

test('trivial-functions skips a body in another language, compiled code, and a SQL body that does not parse', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': SETTINGS,
        'migrations/1_uncounted.sql': UNCOUNTED_FUNCTIONS_SQL,
    });
    expect(await runSandboxCheck(sandbox.path, 'postgres/trivial-functions')).toStrictEqual([]);
});

test('trivial-functions measures SQL-standard functions and empty procedures', async () => {
    const { file, sql, short } = STANDARD_BODIES;
    await using sandbox = await createGitSandbox({ 'gspot.toml': SETTINGS, [file]: sql });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/trivial-functions');
    expect(findings).toHaveLength(short.length);
    for (const [index, { statements, ...finding }] of short.entries()) {
        expect(findings[index]).toMatchObject({ ...finding, file, column: 1, rule: 'trivial-function' });
        expect(findings[index]!.message).toContain(`has ${String(statements)} statement`);
    }
});
