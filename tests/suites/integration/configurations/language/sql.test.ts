import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { readFile, writeFile } from 'node:fs/promises';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { writeSandboxChanges } from '#tests/setup/sandboxes/changes.ts';
import { shareInstalledSandbox } from '#tests/setup/sandboxes/create.ts';
import { spawnGspot, listFindingRows, parseCheckReport } from '#tests/setup/cli/commands.ts';

import {
    INTO_GAP_SQL,
    ROWS_FROM_SQL,
    BODY_JOIN_SOURCE,
    SPECIAL_NAMES_SQL,
    KEYWORD_CALLS_SQL,
    BODY_QUERY_SOURCE,
    BODY_JOIN_FINDINGS,
    FILLING_QUERIES_SQL,
    BODY_QUERY_FINDINGS,
    BODY_EXPRESSIONS_SQL,
    CORRELATED_LATERAL_SQL,
    BODY_EXPRESSION_FINDINGS,
} from '#tests/config/integration/sql.ts';

const SQL_SANDBOX = {
    configurations: ['sql'],
    files: {},
} as const;

const SQL_FUNCTION_SOURCE = `CREATE FUNCTION get_user_name() RETURNS TEXT AS $$ SELECT 'Alex'; $$ LANGUAGE sql;
SELECT get_user_name();
`;

const SQLFLUFF_DIALECT_SETTINGS = {
    tables: `[sql]
dialect = "postgres"
[[scope]]
path = "warehouse"
[scope.sql]
dialect = "duckdb"
[[scope]]
path = "warehouse/child"
`,
} as const;

const installedSandbox = shareInstalledSandbox(SQL_SANDBOX);

test("SQLFluff uses each scope's dialect setting instead of the PostgreSQL default", async () => {
    const { root } = installedSandbox();
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['sql'], SQLFLUFF_DIALECT_SETTINGS),
            'query.sql': 'PRAGMA table_info (users);\n',
            'warehouse/child/query.sql': 'FROM records SELECT id;\n',
        },
    });
    const wrong = await spawnGspot(root, ['check', 'query.sql', '--only', 'sql/sqlfluff', '--json']);
    expect(wrong.code, wrong.stdout + wrong.stderr).toBe(1);
    expect(listFindingRows(parseCheckReport(wrong).report)).toStrictEqual([
        { file: 'query.sql', line: 1, rule: 'PRS' },
    ]);
    const selected = await spawnGspot(root, ['set', 'sql.dialect', 'sqlite']);
    expect(selected.code, selected.stdout + selected.stderr).toBe(0);
    const corrected = await spawnGspot(root, ['check', 'query.sql', '--only', 'sql/sqlfluff', '--json']);
    expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
    const nested = await spawnGspot(root, ['check', 'warehouse/child/query.sql', '--only', 'sql/sqlfluff', '--json']);
    expect(nested.code, nested.stdout + nested.stderr).toBe(0);
    const warehouseDialect = await spawnGspot(root, ['set', 'sql.dialect', 'postgres', '--scope', 'warehouse']);
    expect(warehouseDialect.code, warehouseDialect.stdout + warehouseDialect.stderr).toBe(0);
    const wrongChild = await spawnGspot(root, [
        'check',
        'warehouse/child/query.sql',
        '--only',
        'sql/sqlfluff',
        '--json',
    ]);
    expect(wrongChild.code, wrongChild.stdout + wrongChild.stderr).toBe(1);
    expect(listFindingRows(parseCheckReport(wrongChild).report)).toStrictEqual([
        { file: 'warehouse/child/query.sql', line: 1, rule: 'PRS' },
    ]);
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
    const clean = await spawnGspot(root, command);
    expect(clean.code, clean.stdout + clean.stderr).toBe(0);
    await writeFile(join(root, 'functions.sql'), SQL_FUNCTION_SOURCE.replaceAll('get_user_name', 'GET_USER_NAME'));
    const failed = parseCheckReport(await spawnGspot(root, command));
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
            'wildcard.sql': 'SELECT * FROM orders;\n',
        },
    });
    const failed = parseCheckReport(await spawnGspot(root, ['check', '--only', 'sql/sqlfluff', '--json']));
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    expect(
        failed.report.checks[0]!.findings.map(({ file, column, rule, fixable }) => ({ file, column, rule, fixable })),
    ).toStrictEqual([
        { file: 'keywords.sql', column: 1, rule: 'CP01', fixable: true },
        { file: 'keywords.sql', column: 11, rule: 'CP01', fixable: true },
        { file: 'wildcard.sql', column: 8, rule: 'AM04', fixable: false },
    ]);
    const fixed = parseCheckReport(await spawnGspot(root, ['check', '--only', 'sql/sqlfluff', '--fix', '--json']));
    expect(fixed.code, fixed.stdout + fixed.stderr).toBe(1);
    expect(listFindingRows(fixed.report)).toStrictEqual([{ file: 'wildcard.sql', line: 1, rule: 'AM04' }]);
    expect(await readFile(join(root, 'keywords.sql'), 'utf8')).toBe('SELECT id FROM user_accounts;\n');
    expect(await readFile(join(root, 'wildcard.sql'), 'utf8')).toBe('SELECT * FROM orders;\n');
});

test('SQLFluff reads the SQL inside a Postgres function body, without a fix and without the reference rules', async () => {
    const { root } = installedSandbox();
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['sql'], { tables: '[sql]\ndialect = "postgres"\n' }),
            'items.sql': BODY_QUERY_SOURCE,
        },
    });
    const failed = parseCheckReport(await spawnGspot(root, ['check', 'items.sql', '--only', 'sql/sqlfluff', '--json']));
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
    const defaultLevel = parseCheckReport(await spawnGspot(root, command));
    expect(defaultLevel.code, defaultLevel.stdout + defaultLevel.stderr).toBe(1);
    expect(listFindingRows(defaultLevel.report)).toMatchObject(
        BODY_QUERY_FINDINGS.map(({ line, rule }) => ({ line, rule })),
    );
    await using _levelChange = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['sql'], { level: 'all', tables: '[sql]\ndialect = "postgres"\n' }),
        },
    });
    const allLevel = parseCheckReport(await spawnGspot(root, command));
    expect(
        allLevel.report.checks.flatMap(({ findings }) =>
            findings.filter(({ rule }) => rule === 'AM05').map(({ line, rule }) => ({ line, rule })),
        ),
    ).toStrictEqual([...BODY_JOIN_FINDINGS]);
});

test('SQLFluff reads ANY and EXISTS before a bracket as keywords', async () => {
    const { root } = installedSandbox();
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['sql'], { tables: '[sql]\ndialect = "postgres"\n' }),
            'keywords.sql': KEYWORD_CALLS_SQL,
        },
    });
    const checked = await spawnGspot(root, ['check', 'keywords.sql', '--only', 'sql/sqlfluff', '--json']);
    expect(checked.code, checked.stdout + checked.stderr).toBe(0);
});

test('SQLFluff leaves ST05 off a LATERAL subquery that reads the row before it through a nested CTE', async () => {
    const { root } = installedSandbox();
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['sql'], { level: 'all', tables: '[sql]\ndialect = "postgres"\n' }),
            'lateral.sql': CORRELATED_LATERAL_SQL,
        },
    });
    const checked = await spawnGspot(root, ['check', 'lateral.sql', '--only', 'sql/sqlfluff', '--json']);
    expect(checked.code, checked.stdout + checked.stderr).toBe(0);
});

test('SQLFluff reports nothing that its misreading of ROWS FROM causes', async () => {
    const { root } = installedSandbox();
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['sql'], { level: 'all', tables: '[sql]\ndialect = "postgres"\n' }),
            'rows.sql': ROWS_FROM_SQL,
        },
    });
    const checked = await spawnGspot(root, ['check', 'rows.sql', '--only', 'sql/sqlfluff', '--json']);
    expect(checked.code, checked.stdout + checked.stderr).toBe(0);
});

test('SQLFluff reports no spacing at the gap that the INTO target of a body query leaves', async () => {
    const { root } = installedSandbox();
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['sql'], { tables: '[sql]\ndialect = "postgres"\n' }),
            'find.sql': INTO_GAP_SQL,
        },
    });
    const checked = parseCheckReport(await spawnGspot(root, ['check', 'find.sql', '--only', 'sql/sqlfluff', '--json']));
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
    const checked = parseCheckReport(await spawnGspot(root, ['check', 'load.sql', '--only', 'sql/sqlfluff', '--json']));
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
    const checked = parseCheckReport(
        await spawnGspot(root, ['check', 'touch.sql', '--only', 'sql/sqlfluff', '--json']),
    );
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
    const checked = parseCheckReport(await spawnGspot(root, ['check', 'walk.sql', '--only', 'sql/sqlfluff', '--json']));
    expect(listFindingRows(checked.report)).toStrictEqual([...BODY_EXPRESSION_FINDINGS]);
});
