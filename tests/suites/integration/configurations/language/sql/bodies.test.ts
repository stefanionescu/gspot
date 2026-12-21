import { test, expect } from 'bun:test';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { CLI_BIN, listFindingRows } from '#tests/setup/cli/commands.ts';
import { writeSandboxChanges } from '#tests/setup/sandboxes/changes.ts';

import {
    SQL_SANDBOX,
    INTO_GAP_SQL,
    BODY_JOIN_SOURCE,
    SPECIAL_NAMES_SQL,
    BODY_QUERY_SOURCE,
    BODY_JOIN_FINDINGS,
    FILLING_QUERIES_SQL,
    BODY_QUERY_FINDINGS,
    BODY_EXPRESSIONS_SQL,
    BODY_EXPRESSION_FINDINGS,
} from '#tests/config/integration/sql.ts';

const installedSandbox = createSharedSandbox(SQL_SANDBOX);

test('SQLFluff reads the SQL inside a Postgres function body, without a fix and without the reference rules', async () => {
    const { root } = installedSandbox();
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['sql'], { tables: '[sql]\ndialect = "postgres"\n' }),
            'items.sql': BODY_QUERY_SOURCE,
        },
    });
    const failedOutput = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', 'items.sql', '--only', 'sql/sqlfluff', '--json'],
        { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
    );
    const failed = { ...failedOutput, report: runReportSchema.parse(JSON.parse(failedOutput.stdout)) };
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    expect(
        failed.report.checks[0]!.findings.map(({ line, column, rule, fixable }) => ({ line, column, rule, fixable })),
    ).toStrictEqual([...BODY_QUERY_FINDINGS]);
});

test('SQLFluff reports a bare JOIN in a function body only at level all, which runs AM05', async () => {
    const { root } = installedSandbox();
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['sql'], { tables: '[sql]\ndialect = "postgres"\n' }),
            'items.sql': BODY_JOIN_SOURCE,
        },
    });
    const command = ['check', 'items.sql', '--only', 'sql/sqlfluff', '--json'];
    const defaultLevelOutput = await spawnCommand([process.execPath, CLI_BIN, ...command], {
        cwd: root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    const defaultLevel = {
        ...defaultLevelOutput,
        report: runReportSchema.parse(JSON.parse(defaultLevelOutput.stdout)),
    };
    expect(defaultLevel.code, defaultLevel.stdout + defaultLevel.stderr).toBe(1);
    expect(listFindingRows(defaultLevel.report)).toMatchObject(
        BODY_QUERY_FINDINGS.map(({ line, rule }) => ({ line, rule })),
    );
    await using _levelChange = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['sql'], { level: 'all', tables: '[sql]\ndialect = "postgres"\n' }),
        },
    });
    const allLevelOutput = await spawnCommand([process.execPath, CLI_BIN, ...command], {
        cwd: root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    const allLevel = { ...allLevelOutput, report: runReportSchema.parse(JSON.parse(allLevelOutput.stdout)) };
    expect(
        allLevel.report.checks.flatMap(({ findings }) =>
            findings.filter(({ rule }) => rule === 'AM05').map(({ line, rule }) => ({ line, rule })),
        ),
    ).toStrictEqual([...BODY_JOIN_FINDINGS]);
});

test('SQLFluff reports no spacing at the gap that the INTO target of a body query leaves', async () => {
    const { root } = installedSandbox();
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['sql'], { tables: '[sql]\ndialect = "postgres"\n' }),
            'find.sql': INTO_GAP_SQL,
        },
    });
    const checkedOutput = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', 'find.sql', '--only', 'sql/sqlfluff', '--json'],
        { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
    );
    const checked = { ...checkedOutput, report: runReportSchema.parse(JSON.parse(checkedOutput.stdout)) };
    expect(listFindingRows(checked.report).filter(({ rule }) => rule === 'LT01')).toStrictEqual([]);
});

test('SQLFluff asks no column names or count of a body query that fills variables', async () => {
    const { root } = installedSandbox();
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['sql'], { level: 'all', tables: '[sql]\ndialect = "postgres"\n' }),
            'load.sql': FILLING_QUERIES_SQL,
        },
    });
    const checkedOutput = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', 'load.sql', '--only', 'sql/sqlfluff', '--json'],
        { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
    );
    const checked = { ...checkedOutput, report: runReportSchema.parse(JSON.parse(checkedOutput.stdout)) };
    const rules = new Set(['AM04', 'AL03', 'AL08']);
    expect(listFindingRows(checked.report).filter(({ rule = '' }) => rules.has(rule))).toStrictEqual([]);
});

test('SQLFluff accepts NEW, OLD, and the TG_ names in either case, in a body and in a trigger', async () => {
    const { root } = installedSandbox();
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['sql'], { tables: '[sql]\ndialect = "postgres"\n' }),
            'touch.sql': SPECIAL_NAMES_SQL,
        },
    });
    const checkedOutput = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', 'touch.sql', '--only', 'sql/sqlfluff', '--json'],
        { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
    );
    const checked = { ...checkedOutput, report: runReportSchema.parse(JSON.parse(checkedOutput.stdout)) };
    expect(listFindingRows(checked.report).filter(({ rule }) => rule === 'CP02')).toStrictEqual([]);
});

test('SQLFluff lints the expressions of a PL/pgSQL body at their line and column', async () => {
    const { root } = installedSandbox();
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['sql'], { level: 'all', tables: '[sql]\ndialect = "postgres"\n' }),
            'walk.sql': BODY_EXPRESSIONS_SQL,
        },
    });
    const checkedOutput = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', 'walk.sql', '--only', 'sql/sqlfluff', '--json'],
        { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
    );
    const checked = { ...checkedOutput, report: runReportSchema.parse(JSON.parse(checkedOutput.stdout)) };
    expect(listFindingRows(checked.report)).toStrictEqual([...BODY_EXPRESSION_FINDINGS]);
});
