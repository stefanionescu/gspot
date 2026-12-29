import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { readFile, writeFile } from 'node:fs/promises';
import type { SpawnResult } from '#cli/types/system.ts';
import { writeSqlProject } from '#tests/setup/cli/sql.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { fakeToolExecutables } from '#tests/setup/cli/tools.ts';
import { commitAll, runGitStep } from '#tests/setup/system/git.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { SQL_MIGRATION } from '#tests/config/configurations/language/sql/sqlfluff.ts';

import {
    UNSPACED_ANY,
    PROTECTED_SQL,
    COMMITTED_SQL,
    CORRECTED_SQL,
    UNSAFE_SQL_FIXES,
    PROTECTED_MIGRATIONS,
} from '#tests/config/configurations/language/sql/fix.ts';

function sqlfluffOutput(files: Array<{ filepath: string; violations: object[] }>): SpawnResult {
    const code = files.some(({ violations }) => violations.length > 0) ? 1 : 0;
    const stdout = JSON.stringify(files);
    return { code, stdout, stderr: '', end: 'exited', duration: 1 };
}

test.each([...UNSAFE_SQL_FIXES])('SQLFluff leaves the source intact after $name', async ({ sql, written }) => {
    await using sandbox = await createGitSandbox({});
    await writeSqlProject(sandbox.path, 'postgres', sql);
    using _pins = fakeToolExecutables(['sqlfluff']);
    using _run = fakeCommands('sqlfluff', async (command, options) => {
        const file = command.at(-1) ?? '';
        const path = join(options.cwd, file);
        if (command.includes('fix')) await writeFile(path, written);
        const source = await readFile(path, 'utf8');
        const findings = source.includes('SELECT *')
            ? [{ code: 'AM04', description: 'Unknown column count', start_line_no: 1, start_line_pos: 1 }]
            : [];
        return sqlfluffOutput([{ filepath: file, violations: findings }]);
    });
    const result = await runSandboxChecks(sandbox.path, { only: ['sql/sqlfluff'], fix: true });
    expect(result.fixes?.results).toMatchObject([
        { status: 'failed', changed: [], note: expect.stringContaining(SQL_MIGRATION) as string },
    ]);
    expect(await readFile(join(sandbox.path, SQL_MIGRATION), 'utf8')).toBe(sql);
});

test.each([...PROTECTED_MIGRATIONS])(
    'all SQL fixes protect committed and frozen forward text through $cutoff',
    async ({ cutoff, writable }) => {
        await using sandbox = await createGitSandbox({});
        const root = sandbox.path;
        await writeSqlProject(root, 'postgres', COMMITTED_SQL);
        await writeFile(
            join(root, 'gspot.toml'),
            buildSandboxSettings(['postgres'], {
                tables: `[postgres]\nmigrations_folder = "migrations"\nfrozen_through = "${cutoff}"\n`,
            }),
        );
        commitAll(root, 'historical migration');
        const rollback = COMMITTED_SQL.replace('select 2', 'select 3');
        await createFileTree(root, {
            [SQL_MIGRATION]: rollback,
            'migrations/2_example.sql': UNSPACED_ANY,
            'migrations/3_example.sql': UNSPACED_ANY,
            'migrations/3_example.down.sql': UNSPACED_ANY,
            'queries/example.sql': UNSPACED_ANY,
        });
        runGitStep(root, ['add', 'migrations/3_example.sql']);
        using _pins = fakeToolExecutables(['sqlfluff']);
        const seen: string[] = [];
        using _run = fakeCommands('sqlfluff', async (command, options) => {
            const files = command.filter((argument) => argument.endsWith('.sql'));
            if (command.includes('fix'))
                for (const file of files) {
                    seen.push(file);
                    await writeFile(join(options.cwd, file), UNSPACED_ANY.replace('select', 'SELECT'));
                }
            return sqlfluffOutput(files.map((path) => ({ filepath: path, violations: [] })));
        });
        const result = await runSandboxChecks(root, {
            only: ['postgres/statement-layout', 'sql/sqlfluff', 'sql/keywords', 'postgres/edited-migrations'],
            fix: true,
        });
        expect(seen.toSorted()).toStrictEqual([...writable]);
        expect(result.fixes?.changed.toSorted()).toStrictEqual([...writable]);
        expect(await readFile(join(root, SQL_MIGRATION), 'utf8')).toBe(rollback);
        expect(result.report.checks.find(({ check }) => check === 'postgres/edited-migrations')).toMatchObject({
            scope: '',
            status: 'passed',
            findings: [],
        });
        const paths = new Set<string>(writable);
        for (const file of [
            'migrations/2_example.sql',
            'migrations/3_example.sql',
            'migrations/3_example.down.sql',
            'queries/example.sql',
        ])
            expect(await readFile(join(root, file), 'utf8')).toBe(paths.has(file) ? CORRECTED_SQL : UNSPACED_ANY);
    },
);

test('a warning at a different occurrence of the same expression refuses just that file', async () => {
    await using sandbox = await createGitSandbox({});
    const root = sandbox.path;
    const query = 'select 1;\nSELECT 1;\n';
    await writeSqlProject(root, 'postgres', query);
    await writeFile(join(root, 'safe.sql'), 'select 2;\n');
    using _pins = fakeToolExecutables(['sqlfluff']);
    using _run = fakeCommands('sqlfluff', async (command, options) => {
        const path = join(options.cwd, SQL_MIGRATION);
        if (command.includes('fix')) {
            await writeFile(path, query.toUpperCase());
            await writeFile(join(options.cwd, 'safe.sql'), 'SELECT 2;\n');
        }
        const text = await readFile(path, 'utf8');
        const isFixed = text.startsWith('SELECT');
        const findings = [
            { code: 'LT01', description: 'Space here', start_line_no: isFixed ? 2 : 1, start_line_pos: 7 },
        ];
        return sqlfluffOutput([{ filepath: SQL_MIGRATION, violations: findings }]);
    });
    const result = await runSandboxChecks(root, { only: ['sql/sqlfluff'], fix: true });
    expect(result.fixes?.results).toMatchObject([
        { status: 'failed', changed: ['safe.sql'], note: expect.stringContaining(SQL_MIGRATION) as string },
    ]);
    expect(result.fixes?.changed).toStrictEqual(['safe.sql']);
    expect(await readFile(join(root, SQL_MIGRATION), 'utf8')).toBe(query);
    expect(await readFile(join(root, 'safe.sql'), 'utf8')).toBe('SELECT 2;\n');
});

test('both checks refuse a new finding inside a quoted body before either can write', async () => {
    await using sandbox = await createGitSandbox({});
    const root = sandbox.path;
    const query = 'CREATE FUNCTION app.f() RETURNS BOOL LANGUAGE sql AS $$ SELECT 1 = ANY($1); $$;\n';
    await writeSqlProject(root, 'postgres', query);
    using _pins = fakeToolExecutables(['sqlfluff']);
    using _run = fakeCommands('sqlfluff', async (command, options) => {
        const path = join(options.cwd, SQL_MIGRATION);
        if (command.includes('fix')) await writeFile(path, query.replace('AS $$', 'AS\n$$'));
        const text = await readFile(path, 'utf8');
        const line = text.split('\n', 2)[1];
        const findings =
            line?.trimStart().startsWith('SELECT 1') === true
                ? [{ code: 'LT01', description: 'Space', start_line_no: 2, start_line_pos: line.indexOf('1') + 1 }]
                : [];
        return sqlfluffOutput([{ filepath: SQL_MIGRATION, violations: findings }]);
    });
    const result = await runSandboxChecks(root, { only: ['sql/sqlfluff', 'sql/keywords'], fix: true });
    expect(result.fixes?.results.find(({ check }) => check === 'sql/sqlfluff')).toMatchObject({
        status: 'failed',
        changed: [],
        note: expect.stringContaining(SQL_MIGRATION) as string,
    });
    expect(result.fixes?.changed).toStrictEqual([]);
    expect(await readFile(join(root, SQL_MIGRATION), 'utf8')).toBe(query);
});

test('the formatter sees only the live operator and savepoints replaced and restores the original bytes', async () => {
    await using sandbox = await createGitSandbox({});
    const { original, formattedInput } = PROTECTED_SQL;
    await writeSqlProject(sandbox.path, 'postgres', original);
    const copies: string[] = [];
    using pins = fakeToolExecutables(['sqlfluff']);
    using run = fakeCommands('sqlfluff', async (command, options) => {
        if (command.includes('fix')) {
            const path = join(options.cwd, SQL_MIGRATION);
            const text = await readFile(path, 'utf8');
            copies.push(text);
            await writeFile(path, text.replace('select 1;', 'SELECT 1;'));
        }
        return sqlfluffOutput([]);
    });
    const { report, fixes } = await runSandboxChecks(sandbox.path, { only: ['sql/sqlfluff'], fix: true });
    expect(copies[0]).toBe(formattedInput);
    expect(fixes?.changed).toStrictEqual([SQL_MIGRATION]);
    expect(report.checks).toMatchObject([{ check: 'sql/sqlfluff', status: 'passed', findings: [] }]);
    expect(await readFile(join(sandbox.path, SQL_MIGRATION), 'utf8')).toBe(original.replace('select 1;', 'SELECT 1;'));
});
