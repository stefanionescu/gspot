import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { readFile } from 'node:fs/promises';
import { writeSqlProject } from '#tests/setup/cli/sql.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { fakeToolExecutables } from '#tests/setup/cli/tools.ts';
import { SQL_MIGRATION } from '#tests/config/setup/languages.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { getManifestTarget, readGeneratedFile } from '#tests/setup/cli/generated-files.ts';
import { buildSqlfluffSource, isSqlfluffFindingKept } from '#cli/configurations/language/sql/misreads.ts';

import {
    BODY_EXPRESSIONS_COPY,
    BODY_EXPRESSIONS_FUNCTION,
} from '#tests/config/configurations/language/sql/keywords.ts';
import {
    INTO_GAP_FUNCTION,
    BODY_LINT_FUNCTION,
    BODY_RULES_SETTINGS,
    BODY_EXCLUDED_RULES,
    BODY_LINT_COPY_LINE,
    SQLFLUFF_CAST_SECTION,
    SQLFLUFF_MISREAD_CASES,
    SQLFLUFF_STYLE_SECTIONS,
    POSITIONAL_QUERIES_FUNCTION,
} from '#tests/config/configurations/language/sql/sqlfluff.ts';

/**
Run sql/sqlfluff with a fake SQLFluff that reports nothing on the file itself and the given findings on the copy
of its function bodies, and return the findings with the text of each copy that SQLFluff read and the commands it
received.
*/
async function runFakeSqlfluff(
    root: string,
    bodyFindings: ReadonlyArray<{ code: string; line: number; column: number }>,
): Promise<{
    findings: Array<{
        file: string | undefined;
        column: number | undefined;
        rule: string | undefined;
        line: number | undefined;
        fixable: boolean;
    }>;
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
        findings: findings.map(({ file, rule, line, column, fixable }) => ({ file, rule, line, column, fixable })),
        copies,
        commands: run.mock.calls.map(([command]) => [...command]),
    };
}

test('sql/sqlfluff lints a copy that holds the SQL of each PostgreSQL function body at its line and column', async () => {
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
        { file: SQL_MIGRATION, rule: 'CP01', line: 3, column: 5, fixable: false },
        { file: SQL_MIGRATION, rule: 'CP02', line: 3, column: 49, fixable: false },
        { file: SQL_MIGRATION, rule: 'CP02', line: 3, column: 12, fixable: false },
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
        ['--processes', '1', SQL_MIGRATION],
        ['--processes', '1', '--exclude-rules', BODY_EXCLUDED_RULES, '--ignore', 'parsing', SQL_MIGRATION],
    ]);
});

test('sql/sqlfluff drops LT01 on the gap of an INTO target and keeps it elsewhere', async () => {
    await using sandbox = await createGitSandbox({});
    await writeSqlProject(sandbox.path, 'postgres', INTO_GAP_FUNCTION);
    const { findings } = await runFakeSqlfluff(sandbox.path, [
        { code: 'LT01', line: 5, column: 16 },
        { code: 'LT01', line: 5, column: 46 },
    ]);
    expect(findings).toStrictEqual([{ file: SQL_MIGRATION, rule: 'LT01', line: 5, column: 46, fixable: false }]);
});

test('sql/sqlfluff drops column rules in the select list of a query that fills variables', async () => {
    await using sandbox = await createGitSandbox({});
    await writeSqlProject(sandbox.path, 'postgres', POSITIONAL_QUERIES_FUNCTION);
    const { findings } = await runFakeSqlfluff(sandbox.path, [
        { code: 'AM04', line: 7, column: 14 },
        { code: 'AL03', line: 8, column: 12 },
        { code: 'AL03', line: 8, column: 22 },
        { code: 'AL03', line: 9, column: 12 },
        { code: 'AL03', line: 9, column: 20 },
        { code: 'AL08', line: 10, column: 32 },
    ]);
    expect(findings).toStrictEqual([{ file: SQL_MIGRATION, rule: 'AL03', line: 9, column: 20, fixable: false }]);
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
        { file: SQL_MIGRATION, rule: 'AL03', line: 6, column: 21, fixable: false },
        { file: SQL_MIGRATION, rule: 'CP01', line: 7, column: 20, fixable: false },
    ]);
});

test.each([
    { name: 'a dialect that the PostgreSQL parser does not read', dialect: 'ansi', source: BODY_LINT_FUNCTION },
    { name: 'a file without functions', dialect: 'postgres', source: 'SELECT 1;\n' },
])('sql/sqlfluff runs once for $name', async ({ dialect, source }) => {
    await using sandbox = await createGitSandbox({});
    await writeSqlProject(sandbox.path, dialect, source);
    const { findings, copies, commands } = await runFakeSqlfluff(sandbox.path, [{ code: 'CP01', line: 1, column: 1 }]);
    expect(commands.map((command) => command.at(-1))).toStrictEqual([SQL_MIGRATION]);
    expect({ findings, copies }).toStrictEqual({ findings: [], copies: [] });
});

test.each([...SQLFLUFF_MISREAD_CASES])('sql/sqlfluff keeps $name: $kept', ({ text, finding, kept }) => {
    const reported = { check: 'sql/sqlfluff', file: 'query.sql', message: 'finding', fixable: false, ...finding };
    expect(isSqlfluffFindingKept(reported, buildSqlfluffSource(text))).toBe(kept);
});

test('sqlfluff.cfg leaves the case of keyword calls and of PL/pgSQL names to sql/keywords', async () => {
    const text = await readGeneratedFile(buildSandboxSettings(['sql']), getManifestTarget('sql', 'sqlfluff.cfg'), {});
    expect(text).toContain(
        `[sqlfluff:rules:capitalisation.functions]
extended_capitalisation_policy = lower
ignore_words = ANY,ARRAY,EXISTS,ALL,SOME,NOT,DISTINCT
`,
    );
    expect(text).toContain(
        `[sqlfluff:rules:capitalisation.identifiers]
extended_capitalisation_policy = lower
ignore_words = NEW,OLD,FOUND,SQLERRM,SQLSTATE,TG_ARGV,TG_EVENT,TG_LEVEL,TG_NAME,TG_NARGS,TG_OP,TG_RELID,TG_RELNAME,TG_TABLE_NAME,TG_TABLE_SCHEMA,TG_TAG,TG_WHEN
`,
    );
});

test.each([
    { dialect: 'postgres', sections: [SQLFLUFF_STYLE_SECTIONS, SQLFLUFF_CAST_SECTION] },
    { dialect: 'ansi', sections: [SQLFLUFF_STYLE_SECTIONS] },
])(
    'sqlfluff.cfg of the $dialect dialect asks for <> and named columns, and for :: casts only in a PostgreSQL dialect',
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
