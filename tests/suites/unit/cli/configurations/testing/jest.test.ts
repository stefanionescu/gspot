import { join } from 'node:path';
import { realpathSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { getTool } from '#cli/manifests/tools.ts';
import { runGitStep } from '#tests/setup/system/git.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { COPIES_FOLDER } from '#cli/config/repository/git.ts';
import { fakeToolExecutables } from '#tests/setup/cli/tools.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { buildProcessResult } from '#tests/setup/system/processes.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test('the jest pattern of a nested scope escapes its regex characters', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['jest'], { scopes: [{ path: 'packages/a.b' }] }),
        'jest.config.js': '',
        'source.test.js': '',
        'packages/a.b/jest.config.js': '',
    });
    using _pins = fakeToolExecutables([getTool(readConfigurations().values(), 'jest')]);
    using run = fakeCommands().mockResolvedValue(buildProcessResult());
    await runSandboxCheck(sandbox.path, 'jest/tests', { scope: '' });
    const pattern = new RegExp(run.mock.calls.at(-1)?.[0].at(-1) ?? '', 'u');
    expect(pattern.test('packages/aXb/x.test.ts')).toBe(true);
    expect(pattern.test('packages/a.b/x.test.ts')).toBe(false);
});

test('the jest pattern of the root scope leaves out the check copies, and a copy keeps its own tests', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['jest']),
        'jest.config.js': '',
    });
    const copy = join(sandbox.path, COPIES_FOLDER, '1-x');
    await createFileTree(copy, { 'gspot.toml': buildSandboxSettings(['jest']), 'jest.config.js': '' });
    runGitStep(copy, ['init', '--quiet']);
    using _pins = fakeToolExecutables([getTool(readConfigurations().values(), 'jest')]);
    using run = fakeCommands().mockResolvedValue(buildProcessResult());
    await runSandboxCheck(sandbox.path, 'jest/tests', { scope: '' });
    const rootPattern = new RegExp(run.mock.calls.at(-1)?.[0].at(-1) ?? '', 'u');
    await runSandboxCheck(copy, 'jest/tests', { scope: '' });
    const copyPattern = new RegExp(run.mock.calls.at(-1)?.[0].at(-1) ?? '', 'u');
    expect(rootPattern.test(`${realpathSync(sandbox.path)}/${COPIES_FOLDER}/1-x/a.test.js`)).toBe(false);
    expect(rootPattern.test(`${COPIES_FOLDER}/1-x/a.test.js`)).toBe(false);
    expect(copyPattern.test(`${realpathSync(copy)}/src/a.test.js`)).toBe(true);
});
