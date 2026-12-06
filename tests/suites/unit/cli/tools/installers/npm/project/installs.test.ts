import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { GSPOT_FOLDER } from '#cli/config/system.ts';
import { openSession } from '#cli/engine/session.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { readFile, writeFile } from 'node:fs/promises';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { buildNpmToolInstall } from '#tests/setup/cli/tools.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { CREDENTIAL_PACKAGE_JSON } from '#tests/config/tools/npm.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { installNpmTools, installUnlockedNpmTools } from '#cli/tools/installers/npm/project.ts';

test('npm resolves and installs a stale tool project in one run that starts from no lockfile', async () => {
    await using sandbox = await createGitSandbox({
        'package.json': '{"private":true,"packageManager":"npm@11.19.0"}',
        'gspot.toml': buildSandboxSettings([]),
        [GSPOT_PATHS.npmProject]: CREDENTIAL_PACKAGE_JSON,
        [`${GSPOT_FOLDER}/package-lock.json`]: '{"stale":true}\n',
        [`${GSPOT_PATHS.nodeModules}/stale/package.json`]: '{}\n',
    });
    const runs: Array<{ command: string[]; hasLockfile: boolean; hasModules: boolean }> = [];
    using _npm = fakeCommands('mise', async (command, options) => {
        if (command.at(-1) === '--version')
            return { code: 0, stdout: '11.19.0\n', stderr: '', end: 'exited', duration: 1 };
        runs.push({
            command: command.slice(command.indexOf('--') + 1),
            hasLockfile: existsSync(join(options.cwd, 'package-lock.json')),
            hasModules: existsSync(join(options.cwd, 'node_modules')),
        });
        await writeFile(join(options.cwd, 'package-lock.json'), '{"lockfileVersion":3}\n');
        return { code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 };
    });
    const install = await buildNpmToolInstall(await openSession(sandbox.path));
    await installUnlockedNpmTools(install);
    expect(runs.map(({ hasLockfile, hasModules }) => ({ hasLockfile, hasModules }))).toStrictEqual([
        { hasLockfile: false, hasModules: false },
    ]);
    const [command] = runs.map((run) => run.command);
    expect(command?.slice(0, 2)).toStrictEqual(['npm', 'install']);
    expect(command?.some((argument) => argument.startsWith('--min-release-age='))).toBe(true);
    expect(command?.filter((argument) => ['--package-lock-only', '--no-save'].includes(argument))).toStrictEqual([]);
    expect(await readFile(join(sandbox.path, GSPOT_FOLDER, 'package-lock.json'), 'utf8')).toBe(
        '{"lockfileVersion":3}\n',
    );
});

test('Bun keeps installed modules while it runs the frozen install', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([]),
        'package.json': '{"private":true,"packageManager":"bun@0.0.0-test"}',
        [`${GSPOT_PATHS.nodeModules}/installed`]: 'keep these bytes',
    });
    const installed = join(sandbox.path, GSPOT_PATHS.nodeModules, 'installed');
    using _bun = fakeCommands('mise', async (command) => {
        expect(await readFile(installed, 'utf8')).toBe('keep these bytes');
        const stdout = command.at(-1) === '--version' ? '0.0.0-test\n' : '';
        return { code: 0, stdout, stderr: '', end: 'exited', duration: 1 };
    });
    const session = await openSession(sandbox.path);
    const install = await buildNpmToolInstall(session);
    await installNpmTools(install);
    expect(await readFile(installed, 'utf8')).toBe('keep these bytes');
});

test('Bun installs the tools without running install scripts', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([]),
        'package.json': '{"private":true,"packageManager":"bun@0.0.0-test"}',
    });
    using _bun = fakeCommands('mise', () =>
        Promise.resolve({ code: 0, stdout: '0.0.0-test\n', stderr: '', end: 'exited', duration: 1 }),
    );
    const session = await openSession(sandbox.path);
    const install = await buildNpmToolInstall(session);
    await installNpmTools(install);
    expect(install.steps.flat()).toContain('--ignore-scripts');
});

test.each(['.npmrc', '.yarnrc.yml', 'pnpm-workspace.yaml', 'bunfig.toml'])(
    'a %s in the tool project stops the install before the package manager runs',
    async (name) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings([]),
            'package.json': '{"private":true,"packageManager":"bun@0.0.0-test"}',
            [`.gspot/${name}`]: 'registry=https://registry.example.com/\n',
        });
        using _bun = fakeCommands('mise', () =>
            Promise.resolve({ code: 0, stdout: '0.0.0-test\n', stderr: '', end: 'exited', duration: 1 }),
        );
        const session = await openSession(sandbox.path);
        const install = await buildNpmToolInstall(session);
        const error = await captureRejection(installNpmTools(install));
        expect(error).toMatchObject({ name: 'GspotError', code: 'install' });
        expect(error.message).toContain(`.gspot/${name}`);
        expect(install.steps).toStrictEqual([]);
    },
);
