import { test, expect } from 'bun:test';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { SECTION_CASES, TITLE_CASE_SAMPLE } from '#tests/config/configurations/database/postgres/sections.ts';

import {
    CHECKED_TABLE_SQL,
    DATABASE_CALL_SQL,
    ROLE_POLICIES_SQL,
    DATA_SECTIONS_SQL,
    LOWERCASE_HEADER_SQL,
    ORDERED_MIGRATION_SQL,
} from '#tests/config/configurations/database/postgres/migration-samples.ts';

const SETTINGS = buildSandboxSettings(['postgres'], { level: 'all' });

test.each([
    { name: 'a migration in the order of its sections, with topics and a file header', sql: ORDERED_MIGRATION_SQL },
    { name: 'a file header whose titles start in lower case', sql: LOWERCASE_HEADER_SQL },
    { name: 'the data sections after the grants', sql: DATA_SECTIONS_SQL },
    { name: 'check functions that a table needs, directly or through another one', sql: CHECKED_TABLE_SQL },
    { name: 'a check function that a table calls with the name of its database', sql: DATABASE_CALL_SQL },
    { name: 'the policies of each role in the order of their tables', sql: ROLE_POLICIES_SQL },
])('sections passes $name', async ({ sql }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': SETTINGS, 'migrations/1_layout.sql': sql });
    expect(await runSandboxCheck(sandbox.path, 'postgres/sections')).toStrictEqual([]);
});

test.each([...SECTION_CASES])('sections reports $name', async ({ sql, findings: expected }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': SETTINGS, 'migrations/1_layout.sql': sql });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/sections');
    expect(findings.map(({ rule, line }) => ({ rule, line }))).toStrictEqual(
        expected.map(({ rule, text }) => ({
            rule,
            line: sql.split('\n').findIndex((line) => line.includes(text)) + 1,
        })),
    );
});

test('sections tells how to write a title that names a section in another case', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': SETTINGS,
        'migrations/1_layout.sql': TITLE_CASE_SAMPLE.sql,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/sections');
    expect(findings.map(({ rule, message }) => ({ rule, message }))).toStrictEqual([
        { rule: 'section-banner', message: TITLE_CASE_SAMPLE.message },
    ]);
});

test('sections skips the frozen migrations', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], {
            level: 'all',
            tables: '[postgres]\nfrozen_through = "1"\n',
        }),
        'migrations/1_layout.sql': SECTION_CASES[0].sql,
    });
    expect(await runSandboxCheck(sandbox.path, 'postgres/sections')).toStrictEqual([]);
});
