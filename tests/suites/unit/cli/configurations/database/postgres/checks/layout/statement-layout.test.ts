import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { runSandboxCheck, runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { FROZEN_FORMAT_SETTINGS } from '#tests/config/configurations/database/postgres/sections.ts';
import { CHANGE_MIGRATION_PATH } from '#tests/config/configurations/database/postgres/migrations.ts';
import { VALUE_ROW_CASES, VALUE_ROW_PASSES } from '#tests/config/configurations/database/postgres/value-rows.ts';

import {
    FUNCTION_HEADER_CASES,
    FUNCTION_HEADER_PASSES,
} from '#tests/config/configurations/database/postgres/function-headers.ts';
import {
    CHECK_CONSTRAINT_CASES,
    CHECK_CONSTRAINT_PASSES,
} from '#tests/config/configurations/database/postgres/check-constraints.ts';
import {
    TABLE_PASSES,
    TABLE_FINDING_CASES,
    TABLE_REFERENCE_CASES,
} from '#tests/config/configurations/database/postgres/tables.ts';
import {
    CLAUSE_LINE_CASES,
    CLAUSE_LINE_PASSES,
    STATEMENT_COMMENT_CASES,
} from '#tests/config/configurations/database/postgres/clause-lines.ts';

const SETTINGS = buildSandboxSettings(['postgres'], { level: 'all', tables: '[format]\nprint_width = 80\n' });

test.each([
    ...CLAUSE_LINE_CASES,
    ...CHECK_CONSTRAINT_CASES,
    ...VALUE_ROW_CASES,
    ...FUNCTION_HEADER_CASES,
    ...TABLE_REFERENCE_CASES,
])('statement-layout reports and fixes $name', async ({ sql, rules, fixed }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': SETTINGS, [CHANGE_MIGRATION_PATH]: sql });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/statement-layout');
    expect(findings.map(({ rule, fixable }) => ({ rule, fixable }))).toStrictEqual(
        rules.map((rule) => ({ rule, fixable: true })),
    );
    const result = await runSandboxChecks(sandbox.path, { only: ['postgres/statement-layout'], fix: true });
    expect(result.fixes?.results).toMatchObject([{ status: 'changed', changed: [CHANGE_MIGRATION_PATH] }]);
    expect(await readFile(join(sandbox.path, CHANGE_MIGRATION_PATH), 'utf8')).toBe(fixed);
    expect(await runSandboxCheck(sandbox.path, 'postgres/statement-layout')).toStrictEqual([]);
    const again = await runSandboxChecks(sandbox.path, { only: ['postgres/statement-layout'], fix: true });
    expect(again.fixes?.results).toMatchObject([{ status: 'unchanged' }]);
});

test.each([
    ...CLAUSE_LINE_PASSES,
    ...CHECK_CONSTRAINT_PASSES,
    ...VALUE_ROW_PASSES,
    ...FUNCTION_HEADER_PASSES,
    ...TABLE_PASSES,
])('statement-layout passes $name', async ({ sql }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': SETTINGS, [CHANGE_MIGRATION_PATH]: sql });
    expect(await runSandboxCheck(sandbox.path, 'postgres/statement-layout')).toStrictEqual([]);
});

test.each([...STATEMENT_COMMENT_CASES])('statement-layout reports $name, without a fix', async ({ sql, comment }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': SETTINGS, [CHANGE_MIGRATION_PATH]: sql });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/statement-layout');
    const lines = sql.split('\n');
    const index = lines.findIndex((text) => text.includes(comment));
    expect(findings.map(({ rule, line, column, fixable }) => ({ rule, line, column, fixable }))).toStrictEqual([
        {
            rule: 'statement-comment',
            line: index + 1,
            column: (lines[index] ?? '').indexOf(comment) + 1,
            fixable: false,
        },
    ]);
});

test.each([...TABLE_FINDING_CASES])('statement-layout reports $name, without a fix', async ({ sql, findings }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': SETTINGS, [CHANGE_MIGRATION_PATH]: sql });
    const reported = await runSandboxCheck(sandbox.path, 'postgres/statement-layout');
    expect(reported.map(({ rule, line, fixable }) => ({ rule, line, fixable }))).toStrictEqual(
        findings.map((finding) => ({ ...finding, fixable: false })),
    );
    const result = await runSandboxChecks(sandbox.path, { only: ['postgres/statement-layout'], fix: true });
    expect(result.fixes?.results).toMatchObject([{ status: 'unchanged' }]);
});

test.each([
    {
        name: 'a frozen migration',
        tables: FROZEN_FORMAT_SETTINGS,
        sql: FUNCTION_HEADER_CASES[0].sql,
        reported: 0,
    },
    {
        // The check reports the header, and the run drops the finding by the ignore record.
        name: 'a migration that an ignore record exempts from function-layout',
        tables: `[format]\nprint_width = 80\n\n[[ignore]]\ncheck = "postgres/statement-layout"\nrule = "function-layout"\npaths = ["${CHANGE_MIGRATION_PATH}"]\nreason = "Hand laid out."\n`,
        sql: FUNCTION_HEADER_CASES[0].sql,
        reported: 1,
    },
    {
        name: 'a frozen migration with a table',
        tables: FROZEN_FORMAT_SETTINGS,
        sql: TABLE_FINDING_CASES[0].sql,
        reported: 0,
    },
    {
        name: 'a migration that an ignore record exempts from table-layout',
        tables: `[format]\nprint_width = 80\n\n[[ignore]]\ncheck = "postgres/statement-layout"\nrule = "table-layout"\npaths = ["${CHANGE_MIGRATION_PATH}"]\nreason = "Hand laid out."\n`,
        sql: TABLE_REFERENCE_CASES[0].sql,
        reported: 1,
    },
    {
        name: 'a migration that an ignore record exempts from foreign-key-actions',
        tables: `[format]\nprint_width = 80\n\n[[ignore]]\ncheck = "postgres/statement-layout"\nrule = "foreign-key-actions"\npaths = ["${CHANGE_MIGRATION_PATH}"]\nreason = "The actions follow the old schema."\n`,
        sql: TABLE_FINDING_CASES[4].sql,
        reported: 2,
    },
])('statement-layout leaves $name as it is', async ({ tables, sql, reported }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all', tables }),
        [CHANGE_MIGRATION_PATH]: sql,
    });
    expect(await runSandboxCheck(sandbox.path, 'postgres/statement-layout')).toHaveLength(reported);
    const result = await runSandboxChecks(sandbox.path, { only: ['postgres/statement-layout'], fix: true });
    expect(result.fixes?.results).toMatchObject([{ status: 'unchanged' }]);
    expect(result.report.checks).toMatchObject([{ status: 'passed' }]);
    expect(await readFile(join(sandbox.path, CHANGE_MIGRATION_PATH), 'utf8')).toBe(sql);
});
