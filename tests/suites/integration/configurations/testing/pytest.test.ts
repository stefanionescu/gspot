import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { CLI_BIN } from '#tests/setup/cli/commands.ts';
import { readFile, writeFile } from 'node:fs/promises';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { writeSandboxChanges } from '#tests/setup/sandboxes/changes.ts';

import {
    PRICING_TESTS,
    PYTEST_SANDBOX,
    PYTEST_PYPROJECT,
    ARITHMETIC_TESTS,
    BRACKET_SCOPE_FILES,
    COVERAGE_LIMIT_CASES,
} from '#tests/config/integration/python.ts';

const installedSandbox = createSharedSandbox({ install: false, ...PYTEST_SANDBOX, commands: [['uv', 'sync']] });

test.each([...COVERAGE_LIMIT_CASES])(
    "pytest/tests with a $limit limit uses the project's Python and needs pytest-cov only above 0",
    async ({ coverage, code, result }) => {
        const { root } = installedSandbox();
        const project = PYTEST_PYPROJECT.replace(', "pytest-cov==7.1.0"', '');
        const change = await writeSandboxChanges(installedSandbox(), {
            files: {
                'pyproject.toml': project,
                'uv.lock': await readFile(join(root, 'uv.lock'), 'utf8'),
                'app/test_child.py': 'def test_child():\n    assert 3 * 2 == 6\n',
                'gspot.toml': buildSandboxSettings(['python', 'pytest'], {
                    level: 'all',
                    scopes: [{ path: 'app', configurations: ['python', 'pytest'] }],
                    tables: coverage,
                }),
            },
        });
        try {
            const installed = await spawnCommand(['uv', 'sync'], { cwd: root });
            expect(installed.code, installed.stdout + installed.stderr).toBe(0);
            const lockfile = await readFile(join(root, 'uv.lock'), 'utf8');
            const checkedOutput = await spawnCommand(
                [process.execPath, CLI_BIN, 'check', '--only', 'pytest/tests', '--json', '--verbose'],
                { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
            );
            const checked = { ...checkedOutput, report: runReportSchema.parse(JSON.parse(checkedOutput.stdout)) };
            expect(checked.code, checked.stdout + checked.stderr).toBe(code);
            expect(
                checked.report.checks.map(({ scope, status, command }) => ({
                    scope,
                    status,
                    coverage: command?.some((argument) => argument.startsWith('--cov')),
                })),
            ).toStrictEqual(['', 'app'].map((scope) => ({ scope, ...result })));
            expect(await readFile(join(root, 'pyproject.toml'), 'utf8')).toBe(project);
            expect(await readFile(join(root, 'uv.lock'), 'utf8')).toBe(lockfile);
        } finally {
            await change[Symbol.asyncDispose]();
            await spawnCommand(['uv', 'sync'], { cwd: root });
        }
    },
);

test('pytest/tests with pytest-cov and a limit of 100 reports an untested function in each scope, and passes once a test covers it', async () => {
    const { root } = installedSandbox();
    await using _change = await writeSandboxChanges(installedSandbox(), {
        files: {
            'tests/test_math.py': ARITHMETIC_TESTS.replace('    assert triple(2) == 6\n', ''),
            'app/pricing.py': 'def net(price):\n    return price\n\n\ndef gross(price):\n    return price * 2\n',
            'app/test_pricing.py': PRICING_TESTS,
            'gspot.toml': buildSandboxSettings(['python', 'pytest'], {
                level: 'all',
                scopes: [{ path: 'app', configurations: ['python', 'pytest'] }],
                tables: '[coverage]\nmin_line_percent = 100\n',
            }),
        },
    });
    const command = ['check', '--only', 'pytest/tests', '--json'];
    const failedOutput = await spawnCommand([process.execPath, CLI_BIN, ...command], {
        cwd: root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    const failed = { ...failedOutput, report: runReportSchema.parse(JSON.parse(failedOutput.stdout)) };
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    expect(
        failed.report.checks.map(({ scope, status, findings }) => ({
            scope,
            status,
            findings: findings.map(({ message }) => message),
        })),
    ).toStrictEqual(
        ['', 'app'].map((scope) => ({
            scope,
            status: 'failed',
            findings: [expect.stringContaining('Required test coverage of 100%') as string],
        })),
    );
    await writeFile(join(root, 'tests/test_math.py'), ARITHMETIC_TESTS);
    await writeFile(
        join(root, 'app/test_pricing.py'),
        `${PRICING_TESTS}\n\ndef test_gross():\n    assert gross(2) == 4\n`,
    );
    const coveredOutput = await spawnCommand([process.execPath, CLI_BIN, ...command], {
        cwd: root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    const covered = { ...coveredOutput, report: runReportSchema.parse(JSON.parse(coveredOutput.stdout)) };
    expect(covered.code, covered.stdout + covered.stderr).toBe(0);
    expect(covered.report.checks.map(({ scope, status }) => ({ scope, status }))).toStrictEqual(
        ['', 'app'].map((scope) => ({ scope, status: 'passed' })),
    );
});

test('pytest/tests runs in a scope whose folder name holds brackets, and coverage omits the test files there', async () => {
    const { root } = installedSandbox();
    await using _change = await writeSandboxChanges(installedSandbox(), {
        files: {
            ...BRACKET_SCOPE_FILES,
            'gspot.toml': buildSandboxSettings(['python', 'pytest'], {
                level: 'all',
                tables: String.raw`test_files = ['sites/\[brand\]/support/**']
[coverage]
min_line_percent = 100
[[scope]]
path = "sites/[brand]"
configurations = ["python", "pytest"]
`,
            }),
        },
    });
    const checkedOutput = await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', 'pytest/tests', '--json'], {
        cwd: root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    const checked = { ...checkedOutput, report: runReportSchema.parse(JSON.parse(checkedOutput.stdout)) };
    expect(checked.code, checked.stdout + checked.stderr).toBe(0);
    expect(checked.report.checks.map(({ scope, status }) => ({ scope, status }))).toStrictEqual(
        ['', 'sites/[brand]'].map((scope) => ({ scope, status: 'passed' })),
    );
});
