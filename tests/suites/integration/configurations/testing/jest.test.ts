import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { readFile, writeFile } from 'node:fs/promises';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { SANDBOX_PACKAGES } from '#tests/config/setup/sandboxes.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { CLI_BIN, parseRunResult } from '#tests/setup/cli/commands.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

import {
    MATH_SOURCE,
    MATH_TEST_SOURCE,
    JEST_PROJECT_FILES,
    JEST_COVERAGE_TABLES,
    CORRECTED_MATH_TEST_SOURCE,
    COVERAGE_THRESHOLD_MESSAGE,
} from '#tests/config/integration/javascript.ts';

test("jest/tests at level all uses the scope's coverage limits and runs only that scope's tests", async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript'], {
            level: 'all',
            scopes: [{ path: 'app', configurations: ['jest'] }],
            tables: '[scope.coverage]\nmin_function_percent = 100\n',
        }),
        'package.json': '{"name":"jest-scoped-acceptance","private":true}\n',
        'sibling.test.cjs': 'throw new Error("Tests outside the selected project must not execute");\n',
        'app/package.json': `${JSON.stringify({
            name: 'jest-nested',
            private: true,
            devDependencies: { jest: SANDBOX_PACKAGES.jest },
        })}\n`,
        'app/math.cjs': MATH_SOURCE,
        'app/math.test.cjs': MATH_TEST_SOURCE,
    });

    const uncovered = parseRunResult(
        await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', 'jest/tests', '--json'], {
            cwd: sandbox.path,
            env: { ...GSPOT_ENVIRONMENT },
        }),
    );
    expect(uncovered.code, uncovered.stdout + uncovered.stderr).toBe(1);
    expect(uncovered.report.checks).toMatchObject([
        {
            check: 'jest/tests',
            scope: 'app',
            status: 'failed',
            findings: [
                { file: '', message: expect.stringContaining(COVERAGE_THRESHOLD_MESSAGE) as string },
                {
                    file: '',
                    message: expect.stringContaining('coverage threshold for functions (100%) not met: ') as string,
                },
            ],
        },
    ]);
    await writeFile(join(sandbox.path, 'app/math.test.cjs'), CORRECTED_MATH_TEST_SOURCE);
    const passing = parseRunResult(
        await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', 'jest/tests', '--json'], {
            cwd: sandbox.path,
            env: { ...GSPOT_ENVIRONMENT },
        }),
    );
    expect(passing.code, passing.stdout + passing.stderr).toBe(0);
    expect(passing.report.checks).toMatchObject([
        { check: 'jest/tests', scope: 'app', status: 'passed', findings: [] },
    ]);
});

test("jest/tests leaves out a nested scope with its own config, and keeps the project's ignore patterns", async () => {
    const failing = 'test("fails", () => { expect(1).toBe(2); });\n';
    await using sandbox = await createGitSandbox({
        ...JEST_PROJECT_FILES,
        'gspot.toml': buildSandboxSettings(['jest'], {
            scopes: [
                { path: 'packages/a', configurations: ['jest'] },
                { path: 'packages/a/b', configurations: ['jest'] },
            ],
        }),
        'jest.config.cjs': 'module.exports = { testPathIgnorePatterns: ["/ignored/"] };\n',
        'ignored/ignored.test.cjs': failing,
        'packages/a/jest.config.cjs': 'module.exports = {};\n',
        'packages/a/b/jest.config.cjs': 'module.exports = {};\n',
        'packages/a/b/b.test.cjs': failing,
    });
    const result = parseRunResult(
        await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', 'jest/tests', '--json'], {
            cwd: sandbox.path,
            env: { ...GSPOT_ENVIRONMENT },
        }),
    );
    expect(result.code, result.stdout + result.stderr).toBe(1);
    expect(result.report.checks.map(({ scope, status }) => ({ scope, status }))).toStrictEqual([
        { scope: '', status: 'passed' },
        { scope: 'packages/a', status: 'passed' },
        { scope: 'packages/a/b', status: 'failed' },
    ]);
});

test('jest/tests at level all reports failed tests and keeps the authored files', async () => {
    await using sandbox = await createGitSandbox({
        ...JEST_PROJECT_FILES,
        'gspot.toml': buildSandboxSettings(['jest'], { tables: JEST_COVERAGE_TABLES, level: 'all' }),
        'math.test.cjs': MATH_TEST_SOURCE,
    });
    await writeFile(join(sandbox.path, 'math.test.cjs'), CORRECTED_MATH_TEST_SOURCE.replace('toBe(6)', 'toBe(7)'));
    const failed = parseRunResult(
        await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', 'jest/tests', '--json'], {
            cwd: sandbox.path,
            env: { ...GSPOT_ENVIRONMENT },
        }),
    );
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    expect(
        failed.report.checks[0]!.findings.map(({ check, file, message }) => ({ check, file, message })),
    ).toStrictEqual([{ check: 'jest/tests', file: '', message: '● triples an integer' }]);
    expect(await readFile(join(sandbox.path, 'coverage/authored.txt'), 'utf8')).toBe('preserved report\n');
});

test('jest/tests reports a test file with a missing import as a failed test and passes after the fix', async () => {
    await using sandbox = await createGitSandbox({
        ...JEST_PROJECT_FILES,
        'gspot.toml': buildSandboxSettings(['jest'], { tables: JEST_COVERAGE_TABLES, level: 'all' }),
        'math.test.cjs': 'require("./missing-test-dependency.cjs");\n',
    });
    const unavailable = parseRunResult(
        await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', 'jest/tests', '--json'], {
            cwd: sandbox.path,
            env: { ...GSPOT_ENVIRONMENT },
        }),
    );
    expect(unavailable.code, unavailable.stdout + unavailable.stderr).toBe(1);
    expect(unavailable.report.checks).toMatchObject([
        { check: 'jest/tests', status: 'failed', findings: [{ file: '', message: '● Test suite failed to run' }] },
    ]);
    expect(unavailable.report.checks[0]!.note).toBeUndefined();
    await writeFile(join(sandbox.path, 'math.test.cjs'), CORRECTED_MATH_TEST_SOURCE);
    const recovered = parseRunResult(
        await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', 'jest/tests', '--json'], {
            cwd: sandbox.path,
            env: { ...GSPOT_ENVIRONMENT },
        }),
    );
    expect(recovered.code, recovered.stdout + recovered.stderr).toBe(0);
    expect(recovered.report.checks).toMatchObject([{ check: 'jest/tests', status: 'passed', findings: [] }]);
});
