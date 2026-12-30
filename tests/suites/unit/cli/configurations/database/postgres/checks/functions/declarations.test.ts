import { test, expect } from 'bun:test';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { CHANGE_MIGRATION_PATH } from '#tests/config/configurations/database/postgres/migrations.ts';

import {
    DECLARATION_PASSES,
    SCHEMA_PATH_REPORT,
    DECLARATION_REPORTS,
    UNDECLARED_FUNCTION_FINDINGS,
} from '#tests/config/configurations/database/postgres/declarations.ts';

const SETTINGS = buildSandboxSettings(['postgres'], { level: 'all' });

test.each([...DECLARATION_REPORTS])('function-declarations reports $name', async ({ sql, rules }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': SETTINGS, [CHANGE_MIGRATION_PATH]: sql });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/function-declarations');
    expect(findings.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual(
        rules.map((rule) => ({ file: CHANGE_MIGRATION_PATH, line: 1, rule })),
    );
});

test('function-declarations names the schemas of a search_path that holds more than pg_catalog and pg_temp', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': SETTINGS,
        [CHANGE_MIGRATION_PATH]: SCHEMA_PATH_REPORT.sql,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/function-declarations');
    expect(findings.map(({ rule, fingerprint, message }) => ({ rule, fingerprint, message }))).toStrictEqual([
        { rule: 'search-path', fingerprint: SCHEMA_PATH_REPORT.fingerprint, message: SCHEMA_PATH_REPORT.message },
    ]);
});

test('function-declarations starts each message with the key of the function, which it gives as the fingerprint', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': SETTINGS,
        [CHANGE_MIGRATION_PATH]: DECLARATION_REPORTS[0].sql,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/function-declarations');
    expect(findings.map(({ rule, fingerprint, message }) => ({ rule, fingerprint, message }))).toStrictEqual([
        ...UNDECLARED_FUNCTION_FINDINGS,
    ]);
});

test.each([...DECLARATION_PASSES])('function-declarations passes $name', async ({ migrations }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': SETTINGS,
        ...Object.fromEntries(migrations.map((text, index) => [`migrations/${String(index + 1)}_change.sql`, text])),
    });
    expect(await runSandboxCheck(sandbox.path, 'postgres/function-declarations')).toStrictEqual([]);
});
