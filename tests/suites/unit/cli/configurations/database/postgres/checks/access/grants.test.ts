import { test, expect } from 'bun:test';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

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
        'migrations/1_change.sql': INVOKER_LABEL_FINDING.sql,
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
