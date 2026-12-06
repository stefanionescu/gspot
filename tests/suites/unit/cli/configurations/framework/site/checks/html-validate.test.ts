import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { fakeNpmTool } from '#tests/setup/cli/tools.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test('html-validate that fails without a finding stops with an error', async () => {
    const buildCommand = [
        process.execPath,
        join(import.meta.dir, '../../../../../../../setup/programs/fakes/site-build.ts'),
        '--copy',
        'index.html=dist/index.html',
    ];
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['site'], {
            level: 'all',
            tables: `[site]\nbuild_command = ${JSON.stringify(buildCommand)}\n`,
        }),
        'index.html': '<!doctype html><html lang="en"><title>Home</title></html>\n',
    });
    await fakeNpmTool(sandbox.path, 'html-validate');
    using _run = fakeCommands('html-validate', async (command) => {
        const report = command.find((argument) => argument.startsWith('json='))!.slice('json='.length);
        await writeFile(report, '[]');
        return { code: 1, stdout: '', stderr: 'Cannot load the configuration.', end: 'exited', duration: 1 };
    });
    const error = await captureRejection(runSandboxCheck(sandbox.path, 'site/html-validate'));
    expect(error).toMatchObject({ name: 'CheckStop', status: 'error' });
});
