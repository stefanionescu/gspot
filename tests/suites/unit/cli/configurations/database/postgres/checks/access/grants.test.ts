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
} from '#tests/config/configurations/database/postgres/grants.ts';

test('grants reports GRANT ALL in both direct and default privileges', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all' }),
        ...GRANT_ALL_STATEMENTS.files,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/grants');
    expect(findings.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual(GRANT_ALL_STATEMENTS.findings);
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
    expect(findings.map(({ file, line, rule, message }) => ({ file, line, rule, message }))).toStrictEqual([
        ...expected,
    ]);
});

test.each([...PUBLIC_LEVEL_CASES])('grants with $name', async ({ level, files, findings: expected }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level }),
        ...files,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/grants');
    expect(findings.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual([...expected]);
});
