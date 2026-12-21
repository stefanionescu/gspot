import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { SQL_SANDBOX } from '#tests/config/integration/sql.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { writeSandboxChanges } from '#tests/setup/sandboxes/changes.ts';
import { OFFSET_SQL, SAVEPOINT_SQL, PROTECTED_SQL, REFERENCE_SQL } from '#tests/config/integration/postgres.ts';

const installedSandbox = createSharedSandbox(SQL_SANDBOX);

test('SQLFluff fixes keywords without changing parameters, operators or keyword spacing on either run', async () => {
    const { root, run } = installedSandbox();
    await using _files = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['sql'], { level: 'all', tables: '[sql]\ndialect = "postgres"\n' }),
            'query.sql': PROTECTED_SQL.replace('SELECT', 'select'),
        },
    });
    const args = ['check', '--only', 'sql/sqlfluff,sql/keywords', '--fix', '--json'];
    const first = await run(root, args);
    expect(first.code, first.stdout + first.stderr).toBe(0);
    expect(await readFile(join(root, 'query.sql'), 'utf8')).toBe(PROTECTED_SQL);
    const second = await run(root, args);
    expect(second.code, second.stdout + second.stderr).toBe(0);
    expect(runReportSchema.parse(JSON.parse(second.stdout)).fixes?.changed).toStrictEqual([]);
    expect(await readFile(join(root, 'query.sql'), 'utf8')).toBe(PROTECTED_SQL);
});

test('only the undeclared name in the same join triggers RF02', async () => {
    const { root, run } = installedSandbox();
    await using _files = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['sql'], { level: 'all', tables: '[sql]\ndialect = "postgres"\n' }),
            'query.sql': REFERENCE_SQL,
        },
    });
    const output = await run(root, ['check', '--only', 'sql/sqlfluff', '--json']);
    const report = runReportSchema.parse(JSON.parse(output.stdout));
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
    const report = runReportSchema.parse(JSON.parse(output.stdout));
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
    const report = runReportSchema.parse(JSON.parse(output.stdout));
    expect(report.checks.flatMap((check) => check.findings.map((f) => [f.file, f.rule]))).toStrictEqual([
        ['bad.sql', 'PRS'],
    ]);
    expect(await readFile(join(root, 'query.sql'), 'utf8')).toBe(SAVEPOINT_SQL);
});
