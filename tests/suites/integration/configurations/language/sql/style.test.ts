import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { readFile, writeFile } from 'node:fs/promises';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { SQLFLUFF_CONTROLS } from '#tests/config/integration/sql.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { writeSandboxChanges } from '#tests/setup/sandboxes/changes.ts';
import { assertCheckSample, runCheckOnChanges } from '#tests/setup/cli/samples.ts';
import { CLI_BIN, listFindingRows, parsePassingReport } from '#tests/setup/cli/commands.ts';

import {
    SQL_SANDBOX,
    SQL_FUNCTION_SOURCE,
    WILDCARD_SELECT_SQL,
    SQLFLUFF_STYLE_SAMPLES,
    SQLFLUFF_DIALECT_SETTINGS,
} from '#tests/config/integration/sqlfluff.ts';

function buildSqlLine(width: number): string {
    const start = "SELECT '";
    const end = "' AS label FROM accounts;";
    const value = 'x'.repeat(width - start.length - end.length);
    return `${start}${value}${end}\n`;
}

const installedSandbox = createSharedSandbox(SQL_SANDBOX);

test.each([...SQLFLUFF_STYLE_SAMPLES])('$check reports $expected.rule and passes after the fix', async (sample) => {
    await assertCheckSample(installedSandbox(), sample, runCheckOnChanges);
});

test("SQLFluff uses each scope's dialect setting instead of the PostgreSQL default", async () => {
    const { root } = installedSandbox();
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['sql'], SQLFLUFF_DIALECT_SETTINGS),
            'query.sql': 'PRAGMA table_info (users);\n',
            'warehouse/child/query.sql': 'FROM records SELECT id;\n',
        },
    });
    const wrong = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', 'query.sql', '--only', 'sql/sqlfluff', '--json'],
        { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
    );
    expect(wrong.code, wrong.stdout + wrong.stderr).toBe(1);
    const wrongRows = listFindingRows(runReportSchema.parse(JSON.parse(wrong.stdout)));
    expect(wrongRows).toStrictEqual([{ file: 'query.sql', line: 1, rule: 'PRS' }]);
    const selected = await spawnCommand([process.execPath, CLI_BIN, 'set', 'sql.dialect', 'sqlite'], {
        cwd: root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    expect(selected.code, selected.stdout + selected.stderr).toBe(0);
    const corrected = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', 'query.sql', '--only', 'sql/sqlfluff', '--json'],
        { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
    );
    expect(parsePassingReport(corrected).checks).toMatchObject([{ check: 'sql/sqlfluff', scope: '' }]);
    const nested = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', 'warehouse/child/query.sql', '--only', 'sql/sqlfluff', '--json'],
        { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
    );
    expect(parsePassingReport(nested).checks).toMatchObject([{ check: 'sql/sqlfluff', scope: 'warehouse/child' }]);
    const warehouseDialect = await spawnCommand(
        [process.execPath, CLI_BIN, 'set', 'sql.dialect', 'postgres', '--scope', 'warehouse'],
        { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
    );
    expect(warehouseDialect.code, warehouseDialect.stdout + warehouseDialect.stderr).toBe(0);
    const wrongChild = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', 'warehouse/child/query.sql', '--only', 'sql/sqlfluff', '--json'],
        { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
    );
    expect(wrongChild.code, wrongChild.stdout + wrongChild.stderr).toBe(1);
    const wrongChildRows = listFindingRows(runReportSchema.parse(JSON.parse(wrongChild.stdout)));
    expect(wrongChildRows).toStrictEqual([{ file: 'warehouse/child/query.sql', line: 1, rule: 'PRS' }]);
});

test('SQLFluff reports uppercase function names', async () => {
    const { root } = installedSandbox();
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['sql'], {
                level: 'all',
                tables: '[sql]\ndialect = "postgres"\n',
            }),
            'functions.sql': SQL_FUNCTION_SOURCE,
        },
    });
    const command = ['check', 'functions.sql', '--only', 'sql/sqlfluff', '--json'];
    const clean = await spawnCommand([process.execPath, CLI_BIN, ...command], {
        cwd: root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    expect(parsePassingReport(clean).checks).toMatchObject([{ check: 'sql/sqlfluff', scope: '' }]);
    await writeFile(join(root, 'functions.sql'), SQL_FUNCTION_SOURCE.replaceAll('get_user_name', 'GET_USER_NAME'));
    const failedOutput = await spawnCommand([process.execPath, CLI_BIN, ...command], {
        cwd: root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    const failed = { ...failedOutput, report: runReportSchema.parse(JSON.parse(failedOutput.stdout)) };
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    expect(failed.report.checks[0]!.findings.map(({ line, column, rule }) => ({ line, column, rule }))).toStrictEqual([
        { line: 1, column: 17, rule: 'CP03' },
        { line: 2, column: 8, rule: 'CP03' },
    ]);
});

test('SQLFluff marks only the findings that its fixer corrects, and --fix rewrites them', async () => {
    const { root } = installedSandbox();
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['sql'], { tables: '[sql]\ndialect = "postgres"\n' }),
            'keywords.sql': 'select id from user_accounts;\n',
            'wildcard.sql': WILDCARD_SELECT_SQL,
        },
    });
    const failedOutput = await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', 'sql/sqlfluff', '--json'], {
        cwd: root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    const failed = { ...failedOutput, report: runReportSchema.parse(JSON.parse(failedOutput.stdout)) };
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    expect(
        failed.report.checks[0]!.findings.map(({ file, column, rule, fixable }) => ({ file, column, rule, fixable })),
    ).toStrictEqual([
        { file: 'keywords.sql', column: 1, rule: 'CP01', fixable: true },
        { file: 'keywords.sql', column: 11, rule: 'CP01', fixable: true },
        { file: 'wildcard.sql', column: 8, rule: 'AM04', fixable: false },
    ]);
    const fixedOutput = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--only', 'sql/sqlfluff', '--fix', '--json'],
        { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
    );
    const fixed = { ...fixedOutput, report: runReportSchema.parse(JSON.parse(fixedOutput.stdout)) };
    expect(fixed.code, fixed.stdout + fixed.stderr).toBe(1);
    expect(listFindingRows(fixed.report)).toStrictEqual([{ file: 'wildcard.sql', line: 1, rule: 'AM04' }]);
    expect(await readFile(join(root, 'keywords.sql'), 'utf8')).toBe('SELECT id FROM user_accounts;\n');
    expect(await readFile(join(root, 'wildcard.sql'), 'utf8')).toBe(WILDCARD_SELECT_SQL);
});

test.each([...SQLFLUFF_CONTROLS])(
    'SQLFluff accepts $name and still reports $rule',
    async ({ path, source, level, control, rule }) => {
        const sandbox = installedSandbox();
        const { root } = sandbox;
        await using _change = await writeSandboxChanges(sandbox, {
            files: {
                'gspot.toml': buildSandboxSettings(['sql'], { level, tables: '[sql]\ndialect = "postgres"\n' }),
                [path]: source,
            },
        });
        const command = ['check', path, '--only', 'sql/sqlfluff', '--json'];
        const checked = await sandbox.run(root, command);
        expect(parsePassingReport(checked).checks).toMatchObject([{ check: 'sql/sqlfluff', scope: '', fileCount: 1 }]);
        await writeFile(join(root, path), control);
        const failed = await sandbox.run(root, command);
        expect(failed.code, failed.stderr + failed.stdout).toBe(1);
        const report = runReportSchema.parse(JSON.parse(failed.stdout));
        expect(report.checks).toMatchObject([{ check: 'sql/sqlfluff', scope: '', status: 'failed', fileCount: 1 }]);
        expect(listFindingRows(report).filter((row) => row.rule === rule)).toMatchObject([{ file: path, rule }]);
    },
);

test.each([100, 120, 160])('SQLFluff allows exactly %i columns and reports the next one', async (width) => {
    const sandbox = installedSandbox();
    const tables = width === 120 ? '' : `[format]\nprint_width = ${String(width)}\n`;
    await using _change = await writeSandboxChanges(sandbox, {
        files: {
            'gspot.toml': buildSandboxSettings(['sql'], { tables }),
            'below.sql': buildSqlLine(width - 1),
            'at.sql': buildSqlLine(width),
            'over.sql': buildSqlLine(width + 1),
        },
    });
    const result = await sandbox.run(sandbox.root, ['check', '--only', 'sql/sqlfluff', '--json']);
    expect(result.code, result.stdout + result.stderr).toBe(1);
    const report = runReportSchema.parse(JSON.parse(result.stdout));
    expect(report.checks).toMatchObject([{ check: 'sql/sqlfluff', scope: '', fileCount: 3, status: 'failed' }]);
    expect(listFindingRows(report)).toStrictEqual([{ file: 'over.sql', rule: 'LT05', line: 1 }]);
});
