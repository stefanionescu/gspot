import { join } from 'node:path';
import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { compareText } from '#cli/system/text/order.ts';
import type { LintFinding } from '#tests/types/setup.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import type { ScriptFindingCase } from '#tests/types/configurations.ts';
import { prepareEslint, listLintFindings } from '#tests/setup/eslint/lint.ts';
import { convertToMinimatchGlob } from '#cli/configurations/language/javascript/eslint/files.ts';

import {
    UNLINTED_FILES,
    NODE_SCRIPT_CASES,
    NODE_SCRIPT_FILES,
    NODE_SCRIPT_RULES,
    NODE_SCRIPT_TABLES,
    NESTED_ESLINT_RULES,
    NESTED_ESLINT_PATHS,
    NESTED_ESLINT_FILES,
    WILDCARD_ESLINT_FILES,
    EXTENSIONLESS_SCRIPT_CASES,
    EXTENSIONLESS_SCRIPT_RULES,
} from '#tests/config/configurations/language/javascript/eslint-files.ts';

function buildExpectedFindings(cases: readonly ScriptFindingCase[]): LintFinding[] {
    return cases
        .flatMap((row) =>
            [...row.everyLevel, ...(row.all ?? [])].map(({ ruleId, line }) => ({
                file: row.file,
                rule: ruleId,
                line,
            })),
        )
        .toSorted((left, right) => {
            if (left.file !== right.file) return compareText(left.file, right.file);
            return left.line === right.line ? compareText(left.rule ?? '', right.rule ?? '') : left.line - right.line;
        });
}

test("a child scope's test_files and script_files get the test and script rule blocks", async () => {
    await using sandbox = await testdir({
        ...NESTED_ESLINT_FILES,
        'gspot.toml': buildSandboxSettings(['javascript'], {
            level: 'all',
            tables: '[[scope]]\npath = "app"\ntest_files = ["spec/**"]\n[scope.javascript]\nscript_files = ["scripts/**"]\n',
        }),
    });
    const eslint = await prepareEslint(sandbox.path);
    expect(await listLintFindings(eslint, sandbox.path, NESTED_ESLINT_PATHS, NESTED_ESLINT_RULES)).toStrictEqual([
        { file: 'app/source.js', rule: 'no-console', line: 1 },
        { file: 'app/source.js', rule: 'n/no-process-exit', line: 2 },
    ]);
});

test('a child scope wildcard exempts its tests and scripts without exempting sibling code', async () => {
    await using sandbox = await testdir({
        ...WILDCARD_ESLINT_FILES,
        'gspot.toml': buildSandboxSettings(['javascript'], {
            level: 'all',
            rules: true,
            scopes: [{ path: 'app' }],
            tables: 'test_files = ["**/read.js"]\n[scope.javascript]\nscript_files = { value = ["**/build.js"], reason = "Nested build entrypoints are scripts in this scope." }\n',
        }),
    });
    const eslint = await prepareEslint(sandbox.path);
    expect(await listLintFindings(eslint, sandbox.path, ['app', 'sibling'], ['no-console'])).toStrictEqual([
        { file: 'sibling/build.js', rule: 'no-console', line: 1 },
        { file: 'sibling/read.js', rule: 'no-console', line: 1 },
    ]);
});

test('ESLint lints Node script files by role and shebang, and skips generated, vendored and other files', async () => {
    await using sandbox = await testdir({
        ...NODE_SCRIPT_FILES,
        'gspot.toml': buildSandboxSettings(['typescript'], { level: 'all', tables: NODE_SCRIPT_TABLES }),
    });

    const eslint = await prepareEslint(sandbox.path);
    const paths = NODE_SCRIPT_CASES.map(({ file }) => file);
    const configurations = await Promise.all(
        UNLINTED_FILES.map(async (file) => ({
            file,
            matched: (await eslint.calculateConfigForFile(file)) !== undefined,
        })),
    );
    const findings = {
        results: await listLintFindings(eslint, sandbox.path, paths, NODE_SCRIPT_RULES),
        configurations,
    };
    expect(findings).toStrictEqual({
        results: buildExpectedFindings(NODE_SCRIPT_CASES),
        configurations: UNLINTED_FILES.map((file) => ({ file, matched: false })),
    });
});

test('Node scripts without an extension get syntax, global, engine, import and scope limit findings', async () => {
    await using sandbox = await testdir({
        ...NODE_SCRIPT_FILES,
        'gspot.toml': buildSandboxSettings(['typescript'], { level: 'all', tables: NODE_SCRIPT_TABLES }),
        ...Object.fromEntries(EXTENSIONLESS_SCRIPT_CASES.map(({ file, source }) => [file, source])),
        'source.js': 'export const value = 1;\n',
    });

    const eslint = await prepareEslint(sandbox.path);
    for (const isCorrected of [false, true]) {
        if (isCorrected)
            for (const contract of EXTENSIONLESS_SCRIPT_CASES)
                await writeFile(join(sandbox.path, contract.file), contract.corrected);
        const paths = EXTENSIONLESS_SCRIPT_CASES.map(({ file }) => file);
        const findings = await listLintFindings(eslint, sandbox.path, paths, EXTENSIONLESS_SCRIPT_RULES);
        expect(findings).toStrictEqual(isCorrected ? [] : buildExpectedFindings(EXTENSIONLESS_SCRIPT_CASES));
    }
});

test.each([
    { glob: '!(generated)/**', converted: '@(!(@(generated)*)){,/**}' },
    { glob: '!(scripts)/x/**', converted: '@(!(@(scripts)*))/x/**' },
    { glob: 'src/!(gen)/**', converted: 'src/@(!(@(gen)*)){,/**}' },
    { glob: '!(scripts)', converted: '@(!(scripts))' },
    { glob: '!dist/**', converted: '!dist/**' },
])('ESLint reads $glob as $converted', ({ glob, converted }) => {
    expect(convertToMinimatchGlob(glob)).toBe(converted);
});
