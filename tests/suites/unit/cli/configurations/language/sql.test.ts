import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { EXECUTABLE_FILE } from '#cli/config/system.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { chmod, readFile, writeFile } from 'node:fs/promises';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { executableLayout } from '#cli/system/processes/programs.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { runSandboxCheck, runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { fakeToolExecutables, buildPythonToolFiles } from '#tests/setup/cli/tools.ts';
import { getManifestTarget, readGeneratedFile } from '#tests/setup/cli/generated-files.ts';
import { buildSqlfluffSource, isSqlfluffFindingKept } from '#cli/configurations/language/sql/misreads.ts';

import {
    KEYWORD_CASES,
    KEYWORD_PASSES,
    BODY_EXPRESSIONS_COPY,
    BODY_EXPRESSIONS_FUNCTION,
} from '#tests/config/configurations/language/sql/keywords.ts';
import {
    UNSAFE_SQL_FIXES,
    INTO_GAP_FUNCTION,
    BODY_LINT_FUNCTION,
    BODY_RULES_SETTINGS,
    BODY_EXCLUDED_RULES,
    BODY_LINT_COPY_LINE,
    SQLFLUFF_CAST_SECTION,
    SQLFLUFF_MISREAD_CASES,
    SQLFLUFF_STYLE_SECTIONS,
    FILLING_QUERIES_FUNCTION,
} from '#tests/config/configurations/language/sql/sqlfluff.ts';

const MIGRATION = 'migrations/1_touch.sql';

async function writeSqlProject(root: string, dialect: string, source: string): Promise<void> {
    const executable = join(
        GSPOT_PATHS.pythonEnvironment,
        executableLayout.environmentFolder,
        `sqlfluff${executableLayout.environmentSuffix}`,
    );
    await createFileTree(root, {
        [MIGRATION]: source,
        'gspot.toml': buildSandboxSettings(['sql'], { tables: `[sql]\ndialect = "${dialect}"\n` }),
        '.gspot/configurations/sql/sqlfluff.cfg': '[sqlfluff]\n',
        [executable]: '',
        ...buildPythonToolFiles('sqlfluff'),
    });
    await chmod(join(root, executable), EXECUTABLE_FILE);
}

/**
Run sql/sqlfluff with a fake SQLFluff that reports nothing on the file itself and the given findings on the copy
of its function bodies, and return the findings with the text of each copy that SQLFluff read and the commands it
received.
*/
async function runFakeSqlfluff(
    root: string,
    bodyFindings: ReadonlyArray<{ code: string; line: number; column: number }>,
): Promise<{
    findings: Array<{ rule: string | undefined; line: number | undefined; fixable: boolean }>;
    copies: string[];
    commands: string[][];
}> {
    const copies: string[] = [];
    using _pins = fakeToolExecutables(['sqlfluff']);
    using run = fakeCommands('sqlfluff', async (command, options) => {
        const file = command.at(-1) ?? '';
        if (run.mock.calls.length === 1)
            return {
                code: 0,
                stdout: JSON.stringify([{ filepath: file, violations: [] }]),
                stderr: '',
                end: 'exited',
                duration: 1,
            };
        const copy = await readFile(join(options.cwd, file), 'utf8');
        copies.push(copy);
        const reported = bodyFindings.map(({ code, line, column }) => ({
            code,
            start_line_no: line,
            start_line_pos: column,
            description: `${code} finding`,
        }));
        return {
            code: 1,
            stdout: JSON.stringify([{ filepath: file, violations: reported }]),
            stderr: '',
            end: 'exited',
            duration: 1,
        };
    });
    const findings = await runSandboxCheck(root, 'sql/sqlfluff');
    return {
        findings: findings.map(({ rule, line, fixable }) => ({ rule, line, fixable })),
        copies,
        commands: run.mock.calls.map(([command]) => [...command]),
    };
}

test('sql/sqlfluff lints a copy that holds the SQL of each Postgres function body at its line and column', async () => {
    await using sandbox = await createGitSandbox({});
    await writeSqlProject(sandbox.path, 'postgres', BODY_LINT_FUNCTION);
    const { findings, copies } = await runFakeSqlfluff(sandbox.path, [
        { code: 'CP01', line: 3, column: 5 },
        { code: 'LT01', line: 3, column: 2 },
        { code: 'CP02', line: 3, column: BODY_LINT_COPY_LINE.indexOf('NEW') + 1 },
        { code: 'CP02', line: 3, column: BODY_LINT_COPY_LINE.indexOf('app') + 1 },
    ]);
    expect(copies).toStrictEqual([`\n\n${BODY_LINT_COPY_LINE}\n\n\n`]);
    expect(findings).toStrictEqual([
        { rule: 'CP01', line: 3, fixable: false },
        { rule: 'CP02', line: 3, fixable: false },
        { rule: 'CP02', line: 3, fixable: false },
    ]);
});

test('sql/sqlfluff runs the copy of bodies without the rules that sqlfluff.cfg and the body copy turn off', async () => {
    await using sandbox = await createGitSandbox({});
    await writeSqlProject(sandbox.path, 'postgres', BODY_LINT_FUNCTION);
    await createFileTree(sandbox.path, {
        'gspot.toml': buildSandboxSettings(['sql'], { level: 'basic', tables: BODY_RULES_SETTINGS }),
    });
    const { commands } = await runFakeSqlfluff(sandbox.path, [{ code: 'CP01', line: 3, column: 5 }]);
    expect(commands.map((command) => command.slice(command.indexOf('json') + 1))).toStrictEqual([
        ['--processes', '1', MIGRATION],
        ['--processes', '1', '--exclude-rules', BODY_EXCLUDED_RULES, '--ignore', 'parsing', MIGRATION],
    ]);
});

test('sql/sqlfluff drops LT01 on the gap of an INTO target and keeps it elsewhere', async () => {
    await using sandbox = await createGitSandbox({});
    await writeSqlProject(sandbox.path, 'postgres', INTO_GAP_FUNCTION);
    const { findings } = await runFakeSqlfluff(sandbox.path, [
        { code: 'LT01', line: 5, column: 16 },
        { code: 'LT01', line: 5, column: 46 },
    ]);
    expect(findings).toStrictEqual([{ rule: 'LT01', line: 5, fixable: false }]);
});

test('sql/sqlfluff drops column rules in the select list of a query that fills variables', async () => {
    await using sandbox = await createGitSandbox({});
    await writeSqlProject(sandbox.path, 'postgres', FILLING_QUERIES_FUNCTION);
    const { findings } = await runFakeSqlfluff(sandbox.path, [
        { code: 'AM04', line: 7, column: 14 },
        { code: 'AL03', line: 8, column: 12 },
        { code: 'AL03', line: 8, column: 22 },
        { code: 'AL03', line: 9, column: 12 },
        { code: 'AL03', line: 9, column: 20 },
        { code: 'AL08', line: 10, column: 32 },
    ]);
    expect(findings).toStrictEqual([{ rule: 'AL03', line: 9, fixable: false }]);
});

test('sql/sqlfluff lints the expressions of a body, and keeps column rules on a query that fills a record', async () => {
    await using sandbox = await createGitSandbox({});
    await writeSqlProject(sandbox.path, 'postgres', BODY_EXPRESSIONS_FUNCTION);
    const { findings, copies } = await runFakeSqlfluff(sandbox.path, [
        { code: 'LT09', line: 5, column: 18 },
        { code: 'AL03', line: 6, column: 21 },
        { code: 'CP01', line: 7, column: 20 },
    ]);
    expect(copies).toStrictEqual([BODY_EXPRESSIONS_COPY]);
    expect(findings).toStrictEqual([
        { rule: 'AL03', line: 6, fixable: false },
        { rule: 'CP01', line: 7, fixable: false },
    ]);
});

test.each([
    { name: 'a dialect that the Postgres parser does not read', dialect: 'ansi', source: BODY_LINT_FUNCTION },
    { name: 'a file without functions', dialect: 'postgres', source: 'SELECT 1;\n' },
])('sql/sqlfluff runs once for $name', async ({ dialect, source }) => {
    await using sandbox = await createGitSandbox({});
    await writeSqlProject(sandbox.path, dialect, source);
    const { findings, copies } = await runFakeSqlfluff(sandbox.path, [{ code: 'CP01', line: 1, column: 1 }]);
    expect({ findings, copies }).toStrictEqual({ findings: [], copies: [] });
});

test.each([...SQLFLUFF_MISREAD_CASES])('sql/sqlfluff keeps $name: $kept', ({ text, finding, kept }) => {
    const reported = { check: 'sql/sqlfluff', file: 'query.sql', message: 'finding', fixable: false, ...finding };
    expect(isSqlfluffFindingKept(reported, buildSqlfluffSource(text))).toBe(kept);
});

test('sqlfluff.cfg leaves the case of keyword calls and of PL/pgSQL names to sql/keywords', async () => {
    const text = await readGeneratedFile(buildSandboxSettings(['sql']), getManifestTarget('sql', 'sqlfluff.cfg'), {});
    expect(text).toContain(
        '[sqlfluff:rules:capitalisation.functions]\nextended_capitalisation_policy = lower\nignore_words = ANY,ARRAY,EXISTS,ALL,SOME,NOT,DISTINCT\n',
    );
    expect(text).toContain(
        '[sqlfluff:rules:capitalisation.identifiers]\nextended_capitalisation_policy = lower\nignore_words = NEW,OLD,FOUND,SQLERRM,SQLSTATE,TG_ARGV,TG_EVENT,TG_LEVEL,TG_NAME,TG_NARGS,TG_OP,TG_RELID,TG_RELNAME,TG_TABLE_NAME,TG_TABLE_SCHEMA,TG_TAG,TG_WHEN\n',
    );
});

test.each([
    { dialect: 'postgres', sections: [SQLFLUFF_STYLE_SECTIONS, SQLFLUFF_CAST_SECTION] },
    { dialect: 'ansi', sections: [SQLFLUFF_STYLE_SECTIONS] },
])(
    'sqlfluff.cfg of the $dialect dialect asks for <> and named columns, and for :: casts only in a Postgres dialect',
    async ({ dialect, sections }) => {
        const text = await readGeneratedFile(
            buildSandboxSettings(['sql'], { tables: `[sql]\ndialect = "${dialect}"\n` }),
            getManifestTarget('sql', 'sqlfluff.cfg'),
            {},
        );
        expect(
            [SQLFLUFF_STYLE_SECTIONS, SQLFLUFF_CAST_SECTION].filter((section) => text.includes(section)),
        ).toStrictEqual([...sections]);
    },
);

test.each([...KEYWORD_CASES])('sql/keywords reports and fixes $name', async ({ sql, rules, fixed }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['sql'], { tables: '[sql]\ndialect = "postgres"\n' }),
        [MIGRATION]: sql,
    });
    const findings = await runSandboxCheck(sandbox.path, 'sql/keywords');
    expect(
        Object.fromEntries(
            Map.groupBy(findings, ({ rule = '' }) => rule)
                .entries()
                .map(([rule, found]) => [rule, found.length]),
        ),
    ).toStrictEqual(rules);
    const run = await runSandboxChecks(sandbox.path, { only: ['sql/keywords'], fix: true });
    expect(run.fixes?.results).toMatchObject([{ status: 'changed', changed: [MIGRATION] }]);
    expect(await readFile(join(sandbox.path, MIGRATION), 'utf8')).toBe(fixed);
    expect(await runSandboxCheck(sandbox.path, 'sql/keywords')).toStrictEqual([]);
});

test.each([...KEYWORD_PASSES])('sql/keywords passes $name', async ({ sql }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['sql'], { tables: '[sql]\ndialect = "postgres"\n' }),
        [MIGRATION]: sql,
    });
    expect(await runSandboxCheck(sandbox.path, 'sql/keywords')).toStrictEqual([]);
});

test('sql/keywords skips a scope without the postgres dialect, with a note that names sql.dialect', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['sql']),
        [MIGRATION]: KEYWORD_CASES[1].sql,
    });
    const { report } = await runSandboxChecks(sandbox.path, { only: ['sql/keywords'] });
    expect(report.checks).toMatchObject([
        { check: 'sql/keywords', status: 'skipped', note: expect.stringContaining('sql.dialect') as string },
    ]);
});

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
        return {
            code: 0,
            stdout: JSON.stringify([{ filepath: file, violations: findings }]),
            stderr: '',
            end: 'exited',
            duration: 1,
        };
    });
    const run = await runSandboxChecks(sandbox.path, { only: ['sql/sqlfluff'], fix: true });
    expect(run.fixes?.results).toMatchObject([{ status: 'failed', changed: [] }]);
    expect(await readFile(join(sandbox.path, MIGRATION), 'utf8')).toBe(sql);
});
