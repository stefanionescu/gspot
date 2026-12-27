import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { parsePassingReport } from '#tests/setup/cli/commands.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { writeSandboxChanges } from '#tests/setup/sandboxes/changes.ts';

import {
    OFFSET_SQL,
    SQL_SANDBOX,
    OFFSET_FORMS,
    MULTILINE_FIX,
    MULTILINE_SQL,
    SAVEPOINT_SQL,
    PROTECTED_SQL,
    REFERENCE_SQL,
    BODY_REFERENCES,
    PARAMETER_SCOPES,
    PARAMETER_COMPARISONS,
} from '#tests/config/integration/sqlfluff.ts';

const installedSandbox = createSharedSandbox(SQL_SANDBOX);

async function lintPostgres(source: string) {
    const { root, run } = installedSandbox();
    await using _files = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['sql'], { level: 'all', tables: '[sql]\ndialect = "postgres"\n' }),
            'query.sql': source,
        },
    });
    const output = await run(root, ['check', 'query.sql', '--only', 'sql/sqlfluff', '--json']);
    expect(output.code, output.stdout + output.stderr).toBe(1);
    const report = runReportSchema.parse(JSON.parse(output.stdout));
    expect(report.checks).toMatchObject([{ check: 'sql/sqlfluff', scope: '', status: 'failed', fileCount: 1 }]);
    return report.checks.flatMap(({ findings }) =>
        findings.map(({ file, rule, line, column }) => [file, rule, line, column]),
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
                    ? PROTECTED_SQL
                    : PROTECTED_SQL.replace('SELECT', 'select')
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
        expect(await readFile(join(root, 'query.sql'), 'utf8')).toBe(PROTECTED_SQL);
        const verified = await run(root, ['check', '--only', 'sql/keywords,sql/sqlfluff', '--json']);
        expect(parsePassingReport(verified).checks).toMatchObject([
            { check: 'sql/keywords', scope: '', fileCount: 1 },
            { check: 'sql/sqlfluff', scope: '', fileCount: 1 },
        ]);
        const second = await run(root, commandArguments);
        const rerun = parsePassingReport(second);
        expect(rerun.checks).toMatchObject(rows);
        expect(rerun.fixes?.changed).toStrictEqual([]);
        expect(await readFile(join(root, 'query.sql'), 'utf8')).toBe(PROTECTED_SQL);
    },
);

test('only the undeclared name in the same join triggers RF02', async () => {
    const { root, run } = installedSandbox();
    await using _files = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['sql'], { level: 'all', tables: '[sql]\ndialect = "postgres"\n' }),
            'query.sql': REFERENCE_SQL,
        },
    });
    const output = await run(root, ['check', '--only', 'sql/sqlfluff', '--json']);
    expect(output.code, output.stdout + output.stderr).toBe(1);
    const report = runReportSchema.parse(JSON.parse(output.stdout));
    expect(report.checks).toMatchObject([{ check: 'sql/sqlfluff', scope: '', status: 'failed' }]);
    const refs = report.checks.flatMap((check) => check.findings.filter((f) => f.rule === 'RF02'));
    expect(refs.map((f) => f.column)).toStrictEqual([
        (REFERENCE_SQL.split('\n', 3).at(2) ?? '').indexOf('p_missing') + 1,
    ]);
});

test('only zero offsets without a row limit pass AM09, including nested queries', async () => {
    const { root, run } = installedSandbox();
    await using _files = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['sql'], { level: 'all', tables: '[sql]\ndialect = "postgres"\n' }),
            'query.sql': OFFSET_SQL,
        },
    });
    const output = await run(root, ['check', '--only', 'sql/sqlfluff', '--json']);
    expect(output.code, output.stdout + output.stderr).toBe(1);
    const report = runReportSchema.parse(JSON.parse(output.stdout));
    expect(report.checks).toMatchObject([{ check: 'sql/sqlfluff', scope: '', status: 'failed' }]);
    const offsets = report.checks.flatMap((check) => check.findings.filter((f) => f.rule === 'AM09'));
    expect(offsets.map((f) => f.line)).toStrictEqual([2, 3, 4, 5, 6]);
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
    const output = await run(root, ['check', '--only', 'sql/sqlfluff', '--fix', '--json']);
    expect(output.code, output.stdout + output.stderr).toBe(1);
    const report = runReportSchema.parse(JSON.parse(output.stdout));
    expect(report.checks).toMatchObject([{ check: 'sql/sqlfluff', scope: '', status: 'failed' }]);
    expect(report.checks.flatMap((check) => check.findings.map((f) => [f.file, f.rule]))).toStrictEqual([
        ['bad.sql', 'PRS'],
    ]);
    expect(await readFile(join(root, 'query.sql'), 'utf8')).toBe(SAVEPOINT_SQL);
});

test('one-character parameters and derived columns stay identifiers and real comparisons and aliases still fail', async () => {
    const rows = await lintPostgres(PARAMETER_COMPARISONS);
    expect(rows.filter(([, rule]) => ['PRS', 'AL03', 'ST10'].includes(String(rule)))).toStrictEqual([
        ['query.sql', 'ST10', 8, 10],
        ['query.sql', 'AL03', 10, 8],
        ['query.sql', 'AL03', 10, 16],
    ]);
});

test('a body keeps a real column error after INTO and a table alias cannot escape a sibling query', async () => {
    const rows = await lintPostgres(BODY_REFERENCES);
    expect(rows.filter(([, rule]) => ['PRS', 'RF01', 'RF02', 'RF03'].includes(String(rule)))).toStrictEqual([
        ['query.sql', 'RF02', 8, 34],
        ['query.sql', 'RF01', 25, 12],
        ['query.sql', 'RF03', 47, 36],
    ]);
});

test('only declared names in the same routine or loop leave the reference checks', async () => {
    const rows = await lintPostgres(PARAMETER_SCOPES);
    expect(rows.filter(([, rule]) => ['PRS', 'RF01', 'RF02', 'RF03'].includes(String(rule)))).toStrictEqual([
        ['query.sql', 'RF02', 3, 33],
        ['query.sql', 'RF02', 7, 117],
        ['query.sql', 'RF02', 8, 20],
        ['query.sql', 'RF02', 8, 26],
        ['query.sql', 'RF03', 14, 24],
        ['query.sql', 'RF03', 14, 24],
        ['query.sql', 'RF02', 17, 108],
        ['query.sql', 'RF02', 25, 67],
        ['query.sql', 'RF02', 27, 102],
    ]);
});

test('each select has its own offset and row limit regardless of spelling', async () => {
    const rows = await lintPostgres(OFFSET_FORMS);
    expect(rows.filter(([, rule]) => rule === 'AM09' || rule === 'PRS')).toStrictEqual([
        ...[7, 8, 9, 10].map((line) => ['query.sql', 'AM09', line, 27]),
        ['query.sql', 'AM09', 11, 69],
        ['query.sql', 'AM09', 12, 27],
    ]);
});

test.each(['\n', '\r\n'])('protected statements preserve lines and columns with %j', async (end) => {
    const rows = await lintPostgres(MULTILINE_SQL.replaceAll('\n', () => end));
    expect(rows.filter(([, rule]) => rule === 'CP01' || rule === 'PRS')).toStrictEqual([
        ['query.sql', 'CP01', 4, 1],
        ['query.sql', 'CP01', 7, 1],
        ['query.sql', 'CP01', 12, 11],
    ]);
});

test('a malformed statement leaves earlier savepoints and later positions intact', async () => {
    const rows = await lintPostgres('SAVEPOINT before_error;\nSAVEPOINT;\n');
    expect(rows).toStrictEqual([['query.sql', 'PRS', 2, 1]]);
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
