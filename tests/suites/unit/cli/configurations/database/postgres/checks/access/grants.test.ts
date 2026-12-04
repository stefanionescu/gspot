import { test, expect } from 'bun:test';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

import {
    PUBLIC_LEVEL_CASES,
    CALLER_GRANT_CASES,
    CHILD_SCOPE_GRANTS,
    GRANT_ALL_STATEMENTS,
    RENAMED_DEFINER_GRANTS,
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

test.each([...CALLER_GRANT_CASES])('grants with $name', async ({ migrations, findings: expected }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres']),
        ...Object.fromEntries(migrations.map((sql, index) => [`migrations/${String(index + 1)}_change.sql`, sql])),
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/grants');
    expect(findings.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual([...expected]);
});

test('grants name a SECURITY DEFINER function by the name that a later migration gives it', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres']),
        ...RENAMED_DEFINER_GRANTS.files,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/grants');
    expect(findings.map(({ file, line, rule, message }) => ({ file, line, rule, message }))).toStrictEqual(
        RENAMED_DEFINER_GRANTS.findings,
    );
});

test.each([...PUBLIC_LEVEL_CASES])('grants with $name', async ({ level, migrations, findings: expected }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level }),
        ...Object.fromEntries(migrations.map((sql, index) => [`migrations/${String(index + 1)}_change.sql`, sql])),
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/grants');
    expect(findings.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual([...expected]);
});
