import { sep, join } from 'node:path';
import { realpathSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { openSession } from '#cli/engine/session.ts';
import { runGitStep } from '#tests/setup/system/git.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { COPIES_FOLDER } from '#cli/config/repository/git.ts';
import { fakeToolExecutables } from '#tests/setup/cli/tools.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { runSandboxCheck, runSandboxChecks } from '#tests/setup/cli/checks.ts';

test('the jest pattern of a nested scope escapes its regex characters', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['jest'], { scopes: [{ path: 'packages/a.b' }] }),
        'jest.config.js': '',
        'source.test.js': '',
        'packages/a.b/jest.config.js': '',
    });
    using _pins = fakeToolExecutables(['jest']);
    using run = fakeCommands().mockResolvedValue({ code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 });
    await runSandboxCheck(sandbox.path, 'jest/tests', { scope: '' });
    const pattern = new RegExp(run.mock.calls.at(-1)![0].at(-1)!, 'u');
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
    using _pins = fakeToolExecutables(['jest']);
    using run = fakeCommands().mockResolvedValue({ code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 });
    await runSandboxCheck(sandbox.path, 'jest/tests', { scope: '' });
    const rootPattern = new RegExp(run.mock.calls.at(-1)![0].at(-1)!, 'u');
    await runSandboxCheck(copy, 'jest/tests', { scope: '' });
    expect(run).toHaveBeenCalledTimes(2);
    const copyPattern = new RegExp(run.mock.calls.at(-1)![0].at(-1)!, 'u');
    // Jest turns each / of a pattern into the separator of the system, so the test matches paths written with /.
    const root = realpathSync(sandbox.path).split(sep).join('/');
    expect(rootPattern.test(`${root}/${COPIES_FOLDER}/1-x/a.test.js`)).toBe(false);
    expect(rootPattern.test(`${COPIES_FOLDER}/1-x/a.test.js`)).toBe(false);
    expect(copyPattern.test(`${realpathSync(copy).split(sep).join('/')}/src/a.test.js`)).toBe(true);
});

test('a nested scope with a jest config that does not select Jest leaves its tests and their count to the root', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['jest'], {
            tables: '[[scope]]\npath = "packages/a"\nremoved_configurations = { jest = "The package runs no tests." }\n',
        }),
        'jest.config.js': '',
        'packages/a/jest.config.js': '',
        'packages/a/a.test.js': '',
    });
    using _pins = fakeToolExecutables(['jest']);
    using run = fakeCommands().mockResolvedValue({ code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 });
    using session = await openSession(sandbox.path);
    const { report } = await runSandboxChecks(session, { only: ['jest/tests'] });
    expect(report.checks).toMatchObject([
        { check: 'jest/tests', scope: '', status: 'passed', fileCount: session.repository.files.length, findings: [] },
    ]);
    expect(run).toHaveBeenCalledTimes(1);
    const pattern = new RegExp(run.mock.calls[0]![0].at(-1)!, 'u');
    expect(pattern.test(`${COPIES_FOLDER}/1-x/a.test.js`)).toBe(false);
    expect(pattern.test('packages/a/a.test.js')).toBe(true);
});
