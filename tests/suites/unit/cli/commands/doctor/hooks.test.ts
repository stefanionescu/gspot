import { test, expect } from 'bun:test';
import { dirname, delimiter } from 'node:path';
import { openSession } from '#cli/engine/session.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { runGspot } from '#tests/setup/cli/commands.ts';
import { runGitStep } from '#tests/setup/system/git.ts';
import cliPackage from '#cli-package' with { type: 'json' };
import { doctorOutputSchema } from '#tests/schemas/setup.ts';
import { HOOKS_SETTINGS } from '#tests/config/setup/sandboxes.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { writeProgramCommand } from '#tests/setup/system/programs.ts';
import { overrideEnvironment } from '#tests/setup/system/environment.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test.each([false, true])(
    'doctor starts the Bun hook executable instead of its package script (installed: %s)',
    async (installed) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings([], { tables: HOOKS_SETTINGS }),
            'package.json': JSON.stringify({
                private: true,
                packageManager: 'bun@1.4.2',
                scripts: { gspot: 'exit 99' },
                devDependencies: { '@gspothq/cli': cliPackage.version },
            }),
        });
        if (installed)
            await writeProgramCommand(
                sandbox.path,
                'node_modules/.bin/gspot',
                'fakes/tool',
                '--line',
                cliPackage.version,
            );
        using session = await openSession(sandbox.path);
        await writeEveryGeneratedFile(session, openFiles(sandbox.path));
        runGitStep(sandbox.path, ['config', 'core.hooksPath', '.gspot/hooks']);
        const folders = [process.execPath, Bun.which('git') ?? ''].map((path) => dirname(path));
        using _environment = overrideEnvironment({ PATH: folders.join(delimiter) });
        const diagnosed = await runGspot(sandbox.path, ['doctor', '--json']);
        expect(diagnosed.stderr).toBe('');
        expect(doctorOutputSchema.parse(JSON.parse(diagnosed.stdout)).hooks).toStrictEqual(
            installed
                ? { ready: true, tool: 'gspot', lines: [] }
                : {
                      ready: false,
                      tool: 'gspot',
                      lines: [expect.stringContaining('Install gspot with: bun add') as string],
                  },
        );
    },
);

test('doctor reports a ready hook when the package manager cannot start gspot, because the hook starts it from the bin folder', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { tables: HOOKS_SETTINGS }),
        'package.json': JSON.stringify({
            private: true,
            packageManager: 'pnpm@10.16.0',
            devDependencies: { '@gspothq/cli': cliPackage.version },
        }),
    });
    await writeProgramCommand(sandbox.path, 'node_modules/.bin/gspot', 'fakes/tool', '--line', cliPackage.version);
    using session = await openSession(sandbox.path);
    await writeEveryGeneratedFile(session, openFiles(sandbox.path));
    runGitStep(sandbox.path, ['config', 'core.hooksPath', '.gspot/hooks']);
    const bin = await writeProgramCommand(sandbox.path, 'bin/pnpm', 'fakes/tool', '--exit', '2');
    const folders = [bin, ...[process.execPath, Bun.which('git') ?? ''].map((path) => dirname(path))];
    using _environment = overrideEnvironment({ PATH: folders.join(delimiter) });
    const diagnosed = await runGspot(sandbox.path, ['doctor', '--json']);
    expect(doctorOutputSchema.parse(JSON.parse(diagnosed.stdout)).hooks).toStrictEqual({
        ready: true,
        tool: 'gspot',
        lines: [],
    });
});
