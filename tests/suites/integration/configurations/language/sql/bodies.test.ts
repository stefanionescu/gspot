import { test, expect } from 'bun:test';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { SQL_SANDBOX } from '#tests/config/integration/sqlfluff.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { CLI_BIN, listFindingRows } from '#tests/setup/cli/commands.ts';
import { writeSandboxChanges } from '#tests/setup/sandboxes/changes.ts';

import {
    BODY_CONTROLS,
    BODY_JOIN_SOURCE,
    BODY_QUERY_SOURCE,
    BODY_JOIN_FINDINGS,
    BODY_QUERY_FINDINGS,
    BODY_EXPRESSIONS_SQL,
    BODY_EXPRESSION_FINDINGS,
} from '#tests/config/integration/sql.ts';

const installedSandbox = createSharedSandbox(SQL_SANDBOX);

test('SQLFluff reads the SQL inside a Postgres function body, without a fix or a warning for its declared input', async () => {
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
    expect(failed.report.checks).toMatchObject([{ check: 'sql/sqlfluff', scope: '', fileCount: 1, status: 'failed' }]);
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
    expect(allLevel.code, allLevel.stdout + allLevel.stderr).toBe(1);
    expect(allLevel.report.checks).toMatchObject([
        { check: 'sql/sqlfluff', scope: '', fileCount: 1, status: 'failed' },
    ]);
    expect(
        allLevel.report.checks.flatMap(({ findings }) =>
            findings.filter(({ rule }) => rule === 'AM05').map(({ line, rule }) => ({ line, rule })),
        ),
    ).toStrictEqual([...BODY_JOIN_FINDINGS]);
});

test.each([...BODY_CONTROLS])(
    'SQLFluff reports $name only at the control site',
    async ({ source, rules, expected }) => {
        const { root, run } = installedSandbox();
        await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
            files: {
                'gspot.toml': buildSandboxSettings(['sql'], { level: 'all', tables: '[sql]\ndialect = "postgres"\n' }),
                'check.sql': source,
            },
        });
        const output = await run(root, ['check', 'check.sql', '--only', 'sql/sqlfluff', '--json']);
        expect(output.code, output.stdout + output.stderr).toBe(1);
        const { checks } = runReportSchema.parse(JSON.parse(output.stdout));
        expect(checks).toMatchObject([{ check: 'sql/sqlfluff', scope: '', fileCount: 1, status: 'failed' }]);
        const selected = new Set<string>(rules);
        const rows = checks.flatMap(({ findings }) =>
            findings.filter(({ rule }) => rule !== undefined && selected.has(rule)),
        );
        expect(rows.map(({ file, line, column, rule }) => [file, line, column, rule])).toStrictEqual(
            expected.map((row) => [...row]),
        );
    },
);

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
    expect(checked.code, checked.stdout + checked.stderr).toBe(1);
    expect(checked.report.checks).toMatchObject([{ check: 'sql/sqlfluff', scope: '', fileCount: 1, status: 'failed' }]);
    expect(listFindingRows(checked.report)).toStrictEqual([...BODY_EXPRESSION_FINDINGS]);
});
