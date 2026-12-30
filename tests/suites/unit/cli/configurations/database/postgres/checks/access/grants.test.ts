import { test, expect } from 'bun:test';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { CHANGE_MIGRATION_PATH } from '#tests/config/configurations/database/postgres/migrations.ts';

import {
    RUN_OVERLOADS,
    ROLE_DEFAULTS,
    EXPLICIT_EMPTY_SIGNATURE,
} from '#tests/config/configurations/database/postgres/routines.ts';
import {
    PUBLIC_LEVEL_CASES,
    CALLER_GRANT_CASES,
    CHILD_SCOPE_GRANTS,
    GRANT_MESSAGE_CASES,
    GRANT_ALL_STATEMENTS,
    INVOKER_LABEL_FINDING,
} from '#tests/config/configurations/database/postgres/grants.ts';

test('grants reports GRANT ALL in both direct and default privileges', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all' }),
        ...GRANT_ALL_STATEMENTS.files,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/grants');
    expect(findings.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual(GRANT_ALL_STATEMENTS.findings);
});

test('grants gives a function finding the key of the function as its fingerprint, and a GRANT ALL finding none', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all' }),
        [CHANGE_MIGRATION_PATH]: INVOKER_LABEL_FINDING.sql,
        ...GRANT_ALL_STATEMENTS.files,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/grants');
    expect(findings.map(({ rule, fingerprint }) => ({ rule, fingerprint }))).toStrictEqual([
        { rule: 'grant-all', fingerprint: undefined },
        { rule: 'grant-all', fingerprint: undefined },
        { rule: 'public-execute', fingerprint: INVOKER_LABEL_FINDING.fingerprint },
    ]);
    expect(findings.at(-1)?.message).toBe(INVOKER_LABEL_FINDING.message);
});

test('grants in a child scope skip frozen migrations and report the newer ones', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], {
            level: 'all',
            scopes: [{ path: 'app', configurations: ['postgres'] }],
            tables: '[postgres]\nfrozen_through = "2"\n',
        }),
        ...CHILD_SCOPE_GRANTS.files,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/grants', { scope: 'app' });
    expect(findings.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual(CHILD_SCOPE_GRANTS.findings);
});

test.each([...CALLER_GRANT_CASES])('grants with $name', async ({ files, findings: expected }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres']),
        ...files,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/grants');
    expect(findings.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual([...expected]);
});

test.each([...GRANT_MESSAGE_CASES])('grants name $name', async ({ files, findings: expected }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres']),
        ...files,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/grants');
    expect(
        findings.map(({ file, line, rule, fingerprint, message }) => ({ file, line, rule, fingerprint, message })),
    ).toStrictEqual([...expected]);
});

test.each([...PUBLIC_LEVEL_CASES])('grants with $name', async ({ level, files, findings: expected }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level }),
        ...files,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/grants');
    expect(findings.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual([...expected]);
});

test('an explicit empty argument list selects only the zero-argument function in its schema', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres']),
        'migrations/1_run.sql': EXPLICIT_EMPTY_SIGNATURE,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/grants');
    expect(findings.map(({ line, rule, fingerprint }) => [line, rule, fingerprint])).toStrictEqual([
        [2, 'public-execute', 'public.run()'],
        [4, 'public-execute', 'private.run(int4)'],
    ]);
});

test.each([
    'ALTER FUNCTION public.run SECURITY DEFINER',
    'REVOKE EXECUTE ON FUNCTION public.run FROM PUBLIC',
    'DROP FUNCTION public.run',
    'ALTER FUNCTION public.run RENAME TO renamed',
    'ALTER FUNCTION public.run SET SCHEMA other',
])('the ambiguous command %s changes neither overload', async (command) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all' }),
        'migrations/1_run.sql': `${RUN_OVERLOADS}${command};\n`,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/grants');
    expect(findings.filter(({ rule }) => rule === 'ambiguous-routine')).toMatchObject([
        { file: 'migrations/1_run.sql', line: 3, column: 1 },
    ]);
    expect(
        findings.filter(({ rule }) => rule === 'public-execute').map(({ fingerprint }) => fingerprint),
    ).toStrictEqual(['public.run(int4)', 'public.run(int8)']);
});

test.each([...ROLE_DEFAULTS])('$name', async ({ source, expected }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres']),
        'migrations/1_defaults.sql': source,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/grants');
    expect(findings.map(({ rule, fingerprint }) => [rule, fingerprint])).toStrictEqual(
        expected.map((key) => ['public-execute', key]),
    );
});
