import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { readCliSpecifier, selectStartRunner } from '#cli/repository/projects/runner.ts';
import { OPTIONAL_CLI_PIN, NESTED_LOCKFILE_RUNNER } from '#tests/config/repository/projects.ts';

test('the pnpm install of gspot names the workspace root, because pnpm refuses a plain add there', async () => {
    const packageJson = JSON.stringify({
        packageManager: 'pnpm@10.16.0',
        devDependencies: { '@gspothq/cli': '0.0.0-test' },
    });
    await using workspace = await testdir({
        'package.json': packageJson,
        'pnpm-workspace.yaml': 'packages:\n  - packages/*\n',
    });
    await using single = await testdir({ 'package.json': packageJson });
    expect(selectStartRunner(workspace.path, []).installCommand).toContain('--workspace-root');
    expect(selectStartRunner(single.path, []).installCommand).not.toContain('--workspace-root');
});

test('a gspot pin in optionalDependencies counts, so the package manager starts gspot', async () => {
    await using sandbox = await testdir(OPTIONAL_CLI_PIN.files);
    expect(readCliSpecifier(sandbox.path)).toBe(OPTIONAL_CLI_PIN.specifier);
    expect(selectStartRunner(sandbox.path, []).name).toBe(OPTIONAL_CLI_PIN.runner);
});

test('a Bun project starts gspot with bun x --no-install', async () => {
    await using project = await testdir({
        'package.json': JSON.stringify({ devDependencies: { '@gspothq/cli': '0.0.0-test' } }),
        'bun.lock': '{"lockfileVersion":1}\n',
    });
    expect(selectStartRunner(project.path, ['bun.lock', 'package.json']).command).toBe('bun x --no-install gspot');
});

test('the start runner reads the root package alone, so a tracked lockfile of a nested package leaves it on npm', async () => {
    await using sandbox = await testdir(NESTED_LOCKFILE_RUNNER.files);
    const trackedPaths = Object.keys(NESTED_LOCKFILE_RUNNER.files);
    expect(selectStartRunner(sandbox.path, trackedPaths).name).toBe(NESTED_LOCKFILE_RUNNER.runner);
});
