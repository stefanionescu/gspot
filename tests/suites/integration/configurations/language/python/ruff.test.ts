import { test, expect } from 'bun:test';
import { join, basename } from 'node:path';
import type { RunReport } from '#cli/types/engine.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { readFile, writeFile } from 'node:fs/promises';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { commitAll, runGitStep } from '#tests/setup/system/git.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { executableLayout } from '#cli/system/processes/programs.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { writeSandboxChanges } from '#tests/setup/sandboxes/changes.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { createPythonProject } from '#tests/setup/sandboxes/projects/python.ts';
import { spawnCommand, spawnBlockingCommand } from '#tests/setup/system/processes.ts';
import { CLI_BIN, listFindingRows, parsePassingReport, readSuppressionResults } from '#tests/setup/cli/commands.ts';

import {
    RUFF_SANDBOX,
    PYTEST_SAMPLE,
    VERSION_SOURCE,
    RUFF_SUPPRESSIONS,
    RUFF_VERSION_CASES,
    RUFF_PARAMETER_LIMIT_CASE,
} from '#tests/config/integration/python.ts';

const installedSandbox = createSharedSandbox(RUFF_SANDBOX);

function listScopeRules(
    report: RunReport,
): Record<string, { status: string; rules: ReadonlyArray<string | undefined> }> {
    return Object.fromEntries(
        report.checks.map(({ scope, status, findings }) => [
            scope,
            { status, rules: findings.map(({ rule }) => rule) },
        ]),
    );
}

test.each(['basic', 'all'] as const)('Ruff reports a hardcoded secret only at level all: %s', async (level) => {
    const { root, run } = installedSandbox();
    const sourceFiles = {
        'gspot.toml': buildSandboxSettings(['python'], { level }),
        'settings.py': '"""Application settings."""\n\nSECRET_KEY = "development"\n',
    };
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: sourceFiles,
    });
    const checked = await run(root, ['check', 'settings.py', '--only', 'python/ruff', '--json']);
    const report = runReportSchema.parse(JSON.parse(checked.stdout));
    const code = level === 'all' ? 1 : 0;
    expect([checked.code, report.exitCode]).toStrictEqual([code, code]);
    expect(report.checks).toMatchObject([
        { check: 'python/ruff', scope: '', status: code === 0 ? 'passed' : 'failed' },
    ]);
    const rules = listFindingRows(report).map(({ rule }) => rule);
    expect(rules.includes('S105'), checked.stdout).toBe(level === 'all');
});

test('Ruff selects the pytest lint rules only in the scope that selects pytest, and accepts an assert only in a test file', async () => {
    const { root, run } = installedSandbox();
    const sourceFiles = {
        'gspot.toml': buildSandboxSettings(['python'], {
            level: 'all',
            scopes: [{ path: 'app', configurations: ['pytest'] }],
        }),
        'tests/__init__.py': '"""Root test package."""\n',
        'app/__init__.py': '"""Application package."""\n',
        'app/tests/__init__.py': '"""Application test package."""\n',
        'tests/test_example.py': PYTEST_SAMPLE,
        'app/tests/test_example.py': PYTEST_SAMPLE,
    };
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: sourceFiles,
    });

    const command = ['--only', 'python/ruff', '--json'];
    const failed = await run(root, ['check', 'app/tests/test_example.py', ...command]);
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    const failedRows = listFindingRows(runReportSchema.parse(JSON.parse(failed.stdout)));
    expect(failedRows).toStrictEqual([{ file: 'app/tests/test_example.py', line: 6, rule: 'PT001' }]);
    await writeFile(
        join(root, 'app/tests/test_example.py'),
        PYTEST_SAMPLE.replace('@pytest.fixture()', '@pytest.fixture'),
    );
    const corrected = await run(root, ['check', 'app/tests/test_example.py', ...command]);
    expect(parsePassingReport(corrected).checks).toMatchObject([{ check: 'python/ruff', scope: 'app' }]);
    for (const path of ['app/__init__.py', 'app/tests/test_example.py'])
        await writeFile(join(root, path), '"""An assertion example."""\n\nassert True\n');
    const rootAssertion = await run(root, ['check', 'app/__init__.py', ...command]);
    expect(rootAssertion.code, rootAssertion.stderr).toBe(1);
    const rootAssertionRows = listFindingRows(runReportSchema.parse(JSON.parse(rootAssertion.stdout)));
    expect(rootAssertionRows).toStrictEqual([{ file: 'app/__init__.py', line: 3, rule: 'S101' }]);
});

test('Ruff run by an editor and through gspot formats each scope the same way', async () => {
    const { root, run } = installedSandbox();
    const sourceFiles = {
        'gspot.toml': buildSandboxSettings(['python'], {
            scopes: [{ path: 'app' }],
            tables: `[format]
quotes = "single"

[scope.format]
quotes = "double"
`,
        }),
        'sample.py': 'VALUE = "example"\n',
        'app/sample.py': 'VALUE = "example"\n',
    };
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: sourceFiles,
    });

    const unformatted = await run(root, ['check', 'sample.py', '--only', 'python/ruff-format', '--json']);
    const unformattedChecks = runReportSchema.parse(JSON.parse(unformatted.stdout)).checks;
    expect(
        unformattedChecks.flatMap(({ findings }) => findings.map(({ file, fixable }) => ({ file, fixable }))),
    ).toStrictEqual([{ file: 'sample.py', fixable: true }]);
    const ruff = join(
        root,
        GSPOT_PATHS.pythonEnvironment,
        executableLayout.environmentFolder,
        `ruff${executableLayout.environmentSuffix}`,
    );
    const formats = [
        { file: 'sample.py', formatted: "VALUE = 'example'\n" },
        { file: 'app/sample.py', formatted: 'VALUE = "example"\n' },
    ];
    for (const { file, formatted } of formats) {
        const fixed = await run(root, ['check', file, '--only', 'python/ruff-format', '--fix', '--json']);
        expect(fixed.code, fixed.stdout + fixed.stderr).toBe(0);
        expect(await readFile(join(root, file), 'utf8')).toBe(formatted);
        const editor = spawnBlockingCommand([ruff, 'format', '--check', '--no-cache', file], { cwd: root, env: {} });
        expect(editor.code, editor.stdout + editor.stderr).toBe(0);
    }
});

test("Ruff fixes follow each scope's minimum Python version", async () => {
    const { root, run } = installedSandbox();
    const tables = RUFF_VERSION_CASES.filter(({ scope }) => scope !== '')
        .map(({ scope }) => `[[scope]]\npath = "${scope}"\n`)
        .join('');
    const files = Object.fromEntries(
        RUFF_VERSION_CASES.flatMap(({ scope, requires }) => [
            [
                join(scope, 'pyproject.toml'),
                `[project]
name = "version-example"
version = "1.0.0"
requires-python = "${requires}"
`,
            ],
            [join(scope, 'sample.py'), VERSION_SOURCE],
        ]),
    );
    const sourceFiles = { 'gspot.toml': buildSandboxSettings(['python'], { level: 'all', tables }), ...files };
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: sourceFiles,
    });

    const command = ['check', '--only', 'python/ruff', '--json'];
    const checked = await run(root, command);
    expect(checked.code, checked.stdout + checked.stderr).toBe(1);
    const checkedScopes = listScopeRules(runReportSchema.parse(JSON.parse(checked.stdout)));
    expect(checkedScopes).toStrictEqual(
        Object.fromEntries(RUFF_VERSION_CASES.map(({ scope, rules }) => [scope, { status: 'failed', rules }])),
    );
    const fixed = await run(root, [...command, '--fix']);
    expect(fixed.code, fixed.stdout + fixed.stderr).toBe(1);
    const fixedScopes = listScopeRules(runReportSchema.parse(JSON.parse(fixed.stdout)));
    expect(fixedScopes).toStrictEqual({
        '': { status: 'failed', rules: ['FA100', 'FA100', 'FA100', 'FA100'] },
        legacy: { status: 'failed', rules: ['UP035', 'FA100', 'UP006', 'FA100', 'UP006'] },
        modern: { status: 'failed', rules: ['UP035', 'F401', 'F401'] },
    });
    const sources = await Promise.all(
        RUFF_VERSION_CASES.map(async ({ scope }) => await readFile(join(root, scope, 'sample.py'), 'utf8')),
    );
    expect(sources).toStrictEqual(RUFF_VERSION_CASES.map(({ fixed: source }) => source));
});

test('Ruff from the installed environment reports a staged Python finding while the working tree differs', async () => {
    await using sandbox = await createGitSandbox({});
    await using _project = await createPythonProject(sandbox.path, { indexFile: 'pyproject.toml' });
    const options = { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } };
    const installed = await spawnCommand([process.execPath, CLI_BIN, 'install'], options);
    expect(installed.code, installed.stdout + installed.stderr).toBe(0);
    commitAll(sandbox.path);
    await writeFile(join(sandbox.path, 'source.py'), 'import os\nimport sys\n');
    runGitStep(sandbox.path, ['add', 'source.py']);
    await writeFile(join(sandbox.path, 'source.py'), 'VALUE = 1\n');
    const command = [process.execPath, CLI_BIN, 'check', '--only', 'python/ruff', '--json'];
    const staged = await spawnCommand([...command, '--staged'], options);
    expect(staged.code, staged.stdout + staged.stderr).toBe(1);
    expect(runReportSchema.parse(JSON.parse(staged.stdout)).checks).toMatchObject([
        {
            check: 'python/ruff',
            status: 'failed',
            findings: [
                matchFields({ file: 'source.py', line: 1, rule: 'F401' }),
                matchFields({ file: 'source.py', line: 2, rule: 'F401' }),
            ],
        },
    ]);
    const working = await spawnCommand(command, options);
    expect(working.code, working.stdout + working.stderr).toBe(0);
    expect(runReportSchema.parse(JSON.parse(working.stdout)).checks).toMatchObject([
        { check: 'python/ruff', status: 'passed' },
    ]);
});

test('Ruff reports a function past the default parameter limit', async () => {
    const { language, file, source, finding } = RUFF_PARAMETER_LIMIT_CASE;
    const { root, run } = installedSandbox();
    const sourceFiles = {
        'gspot.toml': buildSandboxSettings([language], { level: 'all' }),
        [file]: source,
    };
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: sourceFiles,
    });
    const result = await run(root, ['check', file, '--only', 'python/ruff', '--json']);
    expect(result.code, result.stdout + result.stderr).toBe(1);
    const resultRows = listFindingRows(runReportSchema.parse(JSON.parse(result.stdout)));
    expect(resultRows.filter(({ rule }) => rule === finding.rule)).toStrictEqual([{ file, ...finding }]);
});

test('suppression detection agrees with Ruff on every noqa comment form and place', async () => {
    const { root } = installedSandbox();
    const paths = RUFF_SUPPRESSIONS.map((_, index) => `source_${String(index)}.py`);
    const sources = Object.fromEntries(RUFF_SUPPRESSIONS.map(({ source }, index) => [paths[index]!, source]));
    const sourceFiles = {
        'gspot.toml': buildSandboxSettings(['python'], { level: 'all' }),
        ...sources,
    };
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: sourceFiles,
    });
    const ruff = join(
        root,
        GSPOT_PATHS.pythonEnvironment,
        executableLayout.environmentFolder,
        `ruff${executableLayout.environmentSuffix}`,
    );
    const toolResult = await spawnCommand(
        [ruff, 'check', '--isolated', '--select', 'F401', '--output-format', 'json', ...paths],
        { cwd: root, env: {} },
    );
    expect(toolResult.code, toolResult.stdout + toolResult.stderr).toBe(1);
    const reported = new Set(
        (JSON.parse(toolResult.stdout) as Array<Record<'filename', string>>).map(({ filename }) => basename(filename)),
    );
    expect(await readSuppressionResults(root, paths, reported)).toStrictEqual(
        RUFF_SUPPRESSIONS.map(({ source, suppressed, directive }, index) => ({
            path: paths[index]!,
            suppressed,
            directives: directive && !source.includes('# reason:') ? [{ line: 1, rule: 'ruff-no-reason' }] : [],
        })),
    );
});

test('--fix keeps a side-effect import, and a suppression at level basic', async () => {
    const { root, run } = installedSandbox();
    const source = 'import readline\n\nVALUE = 1  # noqa: E501\n';
    const sourceFiles = {
        'gspot.toml': buildSandboxSettings(['python'], { level: 'basic' }),
        'sample.py': source,
    };
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: sourceFiles,
    });
    const fixed = await run(root, ['check', 'sample.py', '--only', 'python/ruff', '--fix', '--json']);
    expect(await readFile(join(root, 'sample.py'), 'utf8')).toBe(source);
    const fixedChecks = runReportSchema.parse(JSON.parse(fixed.stdout)).checks;
    expect(fixedChecks.flatMap(({ findings }) => findings.map(({ rule }) => rule))).toStrictEqual(['F401']);
});

test('Ruff accepts assert in custom test files and reports it on paths that test_files drops', async () => {
    const { root, run } = installedSandbox();
    const text = '"""Check a value."""\n\nassert 1 + 1 == 2\n';
    const sourceFiles = {
        'gspot.toml': buildSandboxSettings(['python'], {
            level: 'all',
            tables: 'test_files = ["spec/**", "!spec/app/**"]\n',
        }),
        'spec/check.py': text,
        'spec/app/check.py': text,
        'tests/test_default.py': text,
    };
    await using changes = await writeSandboxChanges(installedSandbox(), { files: sourceFiles });
    const check = 'python/ruff';
    const result = await run(root, ['check', '--only', check, '--json']);
    expect(result.code, result.stdout + result.stderr).toBe(1);
    const { checks } = runReportSchema.parse(JSON.parse(result.stdout));
    expect(checks).toMatchObject([{ check, scope: '', status: 'failed', fileCount: 3 }]);
    expect(
        checks
            .flatMap((row) => row.findings)
            .filter(({ rule }) => rule === 'S101')
            .map(({ file }) => file)
            .toSorted(),
    ).toStrictEqual(['spec/app/check.py', 'tests/test_default.py']);
});
