import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { writeSandboxChanges } from '#tests/setup/sandboxes/changes.ts';
import { parseRunResult, parsePassingReport } from '#tests/setup/cli/commands.ts';

import {
    OFFSET_SQL,
    SQL_SANDBOX,
    OFFSET_FORMS,
    MULTILINE_FIX,
    MULTILINE_SQL,
    SAVEPOINT_SQL,
    REFERENCE_SQL,
    BODY_REFERENCES,
    PARAMETER_SCOPES,
    POSTGRES_SYNTAX_SQL,
    PARAMETER_COMPARISONS,
} from '#tests/config/integration/sqlfluff.ts';

const installedSandbox = createSharedSandbox(SQL_SANDBOX);

async function lintPostgres(source: string, ...rules: string[]) {
    const { root, run } = installedSandbox();
    await using _files = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['sql'], { level: 'all', tables: '[sql]\ndialect = "postgres"\n' }),
            'query.sql': source,
        },
    });
    const result = await run(root, ['check', 'query.sql', '--only', 'sql/sqlfluff', '--json']);
    expect(result.code, result.stdout + result.stderr).toBe(1);
    const report = parseRunResult(result).report;
    expect(report.checks).toMatchObject([{ check: 'sql/sqlfluff', scope: '', status: 'failed', fileCount: 1 }]);
    return report.checks.flatMap(({ findings }) =>
        findings
            .filter(({ rule = '' }) => rules.length === 0 || rule === 'PRS' || rules.includes(rule))
            .map(({ file, rule, line, column, fixable }) => [file, rule, line, column, fixable] as const),
    );
}

test.each(['sql/sqlfluff,sql/keywords', 'sql/keywords,sql/sqlfluff', 'sql/sqlfluff', 'sql/keywords'])(
    '%s keeps operators and ANY spacing through two fixes and an independent check',
    async (only) => {
        const { root, run } = installedSandbox();
        await using _files = await writeSandboxChanges(installedSandbox(), {
            files: {
                'gspot.toml': buildSandboxSettings(['sql'], { level: 'all', tables: '[sql]\ndialect = "postgres"\n' }),
                'query.sql': (only === 'sql/keywords'
                    ? POSTGRES_SYNTAX_SQL
                    : POSTGRES_SYNTAX_SQL.replace('SELECT', 'select')
                ).replace('ANY (', 'ANY('),
            },
        });
        const commandArguments = ['check', '--only', only, '--fix', '--json'];
        const rows = only
            .split(',')
            .toSorted()
            .map((check) => ({ check, scope: '', fileCount: 1 }));
        const first = parsePassingReport(await run(root, commandArguments));
        expect(first.checks).toMatchObject(rows);
        expect(first.fixes?.changed).toStrictEqual(['query.sql']);
        expect(await readFile(join(root, 'query.sql'), 'utf8')).toBe(POSTGRES_SYNTAX_SQL);
        const verified = await run(root, ['check', '--only', 'sql/keywords,sql/sqlfluff', '--json']);
        expect(parsePassingReport(verified).checks).toMatchObject([
            { check: 'sql/keywords', scope: '', fileCount: 1 },
            { check: 'sql/sqlfluff', scope: '', fileCount: 1 },
        ]);
        const second = await run(root, commandArguments);
        const rerun = parsePassingReport(second);
        expect(rerun.checks).toMatchObject(rows);
        expect(rerun.fixes?.changed).toStrictEqual([]);
        expect(await readFile(join(root, 'query.sql'), 'utf8')).toBe(POSTGRES_SYNTAX_SQL);
    },
);

test('only the undeclared name in the same join triggers RF02', async () => {
    const rows = await lintPostgres(REFERENCE_SQL, 'RF02', 'RF03');
    expect(rows).toStrictEqual([['query.sql', 'RF02', 3, 109, false]]);
});

test('only zero offsets without a row limit pass AM09, including nested queries', async () => {
    const rows = await lintPostgres(OFFSET_SQL, 'AM09');
    expect(rows).toStrictEqual([
        ['query.sql', 'AM09', 2, 27, false],
        ['query.sql', 'AM09', 3, 27, false],
        ['query.sql', 'AM09', 4, 27, false],
        ['query.sql', 'AM09', 5, 58, false],
        ['query.sql', 'AM09', 6, 27, false],
    ]);
});

test('SQLFluff fixes SQL between savepoints and still reports malformed savepoints', async () => {
    const { root, run } = installedSandbox();
    await using _files = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['sql'], { level: 'all', tables: '[sql]\ndialect = "postgres"\n' }),
            'query.sql': SAVEPOINT_SQL.replace('SELECT', 'select'),
            'bad.sql': 'SAVEPOINT;\n',
        },
    });
    const result = await run(root, ['check', '--only', 'sql/sqlfluff', '--fix', '--json']);
    expect(result.code, result.stdout + result.stderr).toBe(1);
    const report = parseRunResult(result).report;
    expect(report.checks).toMatchObject([{ check: 'sql/sqlfluff', scope: '', status: 'failed', fileCount: 2 }]);
    expect(report.checks.flatMap(({ findings }) => findings)).toMatchObject([
        { file: 'bad.sql', rule: 'PRS', line: 1, column: 1, fixable: false },
    ]);
    expect(report.fixes?.changed).toStrictEqual(['query.sql']);
    expect(await readFile(join(root, 'query.sql'), 'utf8')).toBe(SAVEPOINT_SQL);
});

test('one-character parameters and derived columns stay identifiers and real comparisons and aliases still fail', async () => {
    const rows = await lintPostgres(PARAMETER_COMPARISONS, 'AL03', 'ST10');
    expect(rows).toStrictEqual([
        ['query.sql', 'ST10', 8, 10, false],
        ['query.sql', 'AL03', 10, 8, false],
        ['query.sql', 'AL03', 10, 16, false],
    ]);
});

test('a body keeps a real column error after INTO and a table alias cannot escape a sibling query', async () => {
    const rows = await lintPostgres(BODY_REFERENCES, 'RF01', 'RF02', 'RF03');
    expect(rows).toStrictEqual([
        ['query.sql', 'RF02', 8, 34, false],
        ['query.sql', 'RF01', 25, 12, false],
        ['query.sql', 'RF03', 47, 36, false],
    ]);
});

test('only declared names in the same routine or loop leave the reference checks', async () => {
    const rows = await lintPostgres(PARAMETER_SCOPES, 'RF01', 'RF02', 'RF03');
    expect(rows).toStrictEqual([
        ['query.sql', 'RF02', 3, 33, false],
        ['query.sql', 'RF02', 7, 117, false],
        ['query.sql', 'RF02', 8, 20, false],
        ['query.sql', 'RF02', 8, 26, false],
        ['query.sql', 'RF03', 14, 24, true],
        ['query.sql', 'RF03', 14, 24, false],
        ['query.sql', 'RF02', 17, 108, false],
        ['query.sql', 'RF02', 25, 67, false],
        ['query.sql', 'RF02', 27, 102, false],
    ]);
});

test('each select has its own offset and row limit regardless of spelling', async () => {
    const rows = await lintPostgres(OFFSET_FORMS, 'AM09');
    expect(rows).toStrictEqual([
        ...[7, 8, 9, 10].map((line) => ['query.sql', 'AM09', line, 27, false] as const),
        ['query.sql', 'AM09', 11, 69, false],
        ['query.sql', 'AM09', 12, 27, false],
    ]);
});

test.each(['\n', '\r\n'])('protected statements preserve lines and columns with %j', async (end) => {
    const rows = await lintPostgres(
        MULTILINE_SQL.replaceAll('\n', () => end),
        'CP01',
    );
    expect(rows).toStrictEqual([
        ['query.sql', 'CP01', 4, 1, true],
        ['query.sql', 'CP01', 7, 1, true],
        ['query.sql', 'CP01', 12, 11, true],
    ]);
});

test('a malformed statement leaves earlier savepoints and later positions intact', async () => {
    const rows = await lintPostgres('SAVEPOINT before_error;\nSAVEPOINT;\n');
    expect(rows).toStrictEqual([['query.sql', 'PRS', 2, 1, false]]);
});

test('the fixer restores multiline savepoints and commented operators byte for byte', async () => {
    const { root, run } = installedSandbox();
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['sql'], { level: 'all', tables: '[sql]\ndialect = "postgres"\n' }),
            'queries.sql': MULTILINE_FIX.replaceAll('SELECT', 'select'),
        },
    });
    const commandArguments = ['check', '--only', 'sql/keywords,sql/sqlfluff', '--fix', '--json'];
    const first = parsePassingReport(await run(root, commandArguments));
    const rows = [
        { check: 'sql/keywords', scope: '', fileCount: 1 },
        { check: 'sql/sqlfluff', scope: '', fileCount: 1 },
    ];
    expect(first.checks).toMatchObject(rows);
    expect(first.fixes?.changed).toStrictEqual(['queries.sql']);
    expect(await readFile(join(root, 'queries.sql'), 'utf8')).toBe(MULTILINE_FIX);
    const second = parsePassingReport(await run(root, commandArguments));
    expect(second.checks).toMatchObject(rows);
    expect(second.fixes?.changed).toStrictEqual([]);
    expect(await readFile(join(root, 'queries.sql'), 'utf8')).toBe(MULTILINE_FIX);
});
