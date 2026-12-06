import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { rm, writeFile } from 'node:fs/promises';
import { CLI_BIN } from '#tests/setup/cli/commands.ts';
import { commitAll } from '#tests/setup/system/git.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { createFileTree, type TestdirResult } from 'testdirs';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { linkInstalledModules } from '#tests/setup/sandboxes/node-modules.ts';

import {
    UNTESTED_SOURCE,
    VITEST_CONFIG_FILES,
    COVERAGE_ZERO_LIMITS,
    VITEST_PROJECT_FILES,
    REMINDER_TEMPLATE_EDIT,
    REMINDER_TEMPLATE_FILES,
} from '#tests/config/integration/vitest.ts';

async function createVitestProject(tables: string): Promise<TestdirResult> {
    await using resources = new AsyncDisposableStack();
    const sandbox = resources.use(await createGitSandbox(VITEST_PROJECT_FILES));
    await createFileTree(join(sandbox.path, 'app'), VITEST_PROJECT_FILES);
    await linkInstalledModules(join(sandbox.path, 'node_modules'));
    await writeFile(
        join(sandbox.path, 'gspot.toml'),
        buildSandboxSettings(['typescript', 'vitest'], {
            level: 'all',
            tables,
            scopes: [{ path: 'app', configurations: ['typescript', 'vitest'] }],
        }),
    );
    resources.move();
    return sandbox;
}

test('vitest/tests reports coverage under its limit and passes after the fix, in the root and a scope', async () => {
    await using sandbox = await createVitestProject('[coverage]\nmin_line_percent = 100\nmin_function_percent = 100\n');
    const source = join(sandbox.path, 'app/src/public.ts');
    await writeFile(source, UNTESTED_SOURCE);
    const failedOutput = await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', 'vitest/tests', '--json'], {
        cwd: sandbox.path,
        env: { ...GSPOT_ENVIRONMENT },
    });
    const failed = { ...failedOutput, report: runReportSchema.parse(JSON.parse(failedOutput.stdout)) };
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    expect(
        failed.report.checks.map(({ scope, status, findings }) => ({
            scope,
            status,
            messages: findings.map(({ message }) => message),
        })),
    ).toStrictEqual([
        { scope: '', status: 'passed', messages: [] },
        {
            scope: 'app',
            status: 'failed',
            messages: [
                expect.stringMatching(/^Coverage for lines .* threshold \(100%\)$/u) as string,
                expect.stringMatching(/^Coverage for functions .* threshold \(100%\)$/u) as string,
            ],
        },
    ]);
    await writeFile(source, VITEST_PROJECT_FILES['src/public.ts']);
    const correctedOutput = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--only', 'vitest/tests', '--json'],
        { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } },
    );
    const corrected = { ...correctedOutput, report: runReportSchema.parse(JSON.parse(correctedOutput.stdout)) };
    expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
    expect(corrected.report.checks.map(({ scope, status }) => ({ scope, status }))).toStrictEqual([
        { scope: '', status: 'passed' },
        { scope: 'app', status: 'passed' },
    ]);
});

test('vitest/tests at the root leaves out a nested scope with its own config that a root project also reads', async () => {
    await using sandbox = await createGitSandbox({
        ...VITEST_PROJECT_FILES,
        'gspot.toml': buildSandboxSettings(['vitest'], {
            scopes: [{ path: 'packages/a', configurations: ['vitest'] }],
        }),
        'vitest.config.mjs': "export default { test: { projects: ['packages/*'] } };\n",
        'packages/a/vitest.config.mjs': 'export default {};\n',
        'packages/a/a.test.js':
            "import { expect, test } from 'vitest';\ntest('fails', () => { expect(1).toBe(2); });\n",
    });
    await linkInstalledModules(join(sandbox.path, 'node_modules'));
    const checkedOutput = await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', 'vitest/tests', '--json'], {
        cwd: sandbox.path,
        env: { ...GSPOT_ENVIRONMENT },
    });
    const checked = { ...checkedOutput, report: runReportSchema.parse(JSON.parse(checkedOutput.stdout)) };
    expect(checked.report.checks.map(({ scope, status }) => ({ scope, status }))).toStrictEqual([
        { scope: '', status: 'passed' },
        { scope: 'packages/a', status: 'failed' },
    ]);
});

test('vitest/tests without a Vitest config runs none of the test files that other checks copy', async () => {
    await using sandbox = await createVitestProject(COVERAGE_ZERO_LIMITS);
    for (const folder of ['', 'app']) await rm(join(sandbox.path, folder, 'vitest.config.mjs'));
    const marker = join(sandbox.path, 'copy-ran.txt');
    await createFileTree(join(sandbox.path, '.gspot-copies/1234-copy'), {
        'test/copied.test.ts': `import { test } from 'vitest';\nimport { writeFileSync } from 'node:fs';\ntest('copied', () => { writeFileSync(${JSON.stringify(marker)}, ''); });\n`,
    });
    const checked = await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', 'vitest/tests', '--json'], {
        cwd: sandbox.path,
        env: { ...GSPOT_ENVIRONMENT },
    });
    expect(checked.code, checked.stdout + checked.stderr).toBe(0);
    expect(existsSync(marker)).toBe(false);
});

test('vitest/tests runs when only a template that a test reads changes, and names the failed test file', async () => {
    await using sandbox = await createGitSandbox({
        ...VITEST_CONFIG_FILES,
        ...REMINDER_TEMPLATE_FILES,
        'gspot.toml': buildSandboxSettings(['vitest']),
    });
    commitAll(sandbox.path);
    await linkInstalledModules(join(sandbox.path, 'node_modules'));
    const passed = await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', 'vitest/tests'], {
        cwd: sandbox.path,
        env: { ...GSPOT_ENVIRONMENT },
    });
    expect(passed.code, passed.stdout + passed.stderr).toBe(0);
    await writeFile(join(sandbox.path, 'src/template.html'), REMINDER_TEMPLATE_EDIT);
    const failedOutput = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--base', 'HEAD', '--only', 'vitest/tests', '--json'],
        { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } },
    );
    const failed = { ...failedOutput, report: runReportSchema.parse(JSON.parse(failedOutput.stdout)) };
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    expect(failed.report.checks.flatMap(({ findings }) => findings.map(({ file }) => file))).toStrictEqual([
        'src/template.test.ts',
    ]);
});
