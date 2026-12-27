import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { GSPOT_FOLDER } from '#cli/config/system.ts';
import { openSession } from '#cli/engine/session.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { readFile, writeFile } from 'node:fs/promises';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { buildNpmToolInstall } from '#tests/setup/cli/tools.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { CREDENTIAL_TOKEN, CREDENTIAL_LOCKFILE, CREDENTIAL_PACKAGE_JSON } from '#tests/config/tools/npm.ts';
import { installNpmTools, planNpmLockfile, installUnlockedNpmTools } from '#cli/tools/installers/npm/project.ts';

import {
    NPM_TOOL_PROJECT,
    LOCKFILE_CREDENTIAL_MESSAGE,
    NPM_LOCKFILE_CREDENTIAL_MESSAGE,
} from '#cli/config/tools/installers.ts';

async function captureLockfileRefusal(root: string, packageJson: string, lockfile: string) {
    await createFileTree(root, {
        '.npmrc': `registry=https://registry.example.com/\n//registry.example.com/:_authToken=${CREDENTIAL_TOKEN}\n`,
        'package.json': '{"private":true,"packageManager":"bun@1.4.2"}\n',
        [GSPOT_PATHS.npmProject]: packageJson,
        [`${GSPOT_FOLDER}/bun.lock`]: lockfile,
        'gspot.toml': buildSandboxSettings([]),
    });
    using session = await openSession(root);
    const install = await buildNpmToolInstall(session);
    return await captureRejection(
        planNpmLockfile(install, { path: GSPOT_PATHS.npmProject, content: CREDENTIAL_PACKAGE_JSON }),
    );
}

test('a failed installation hides credentials', async () => {
    const refusal = 'HTTP 403 Forbidden';
    await using sandbox = await createGitSandbox({});
    const token = 'synthetic-registry-failure-token';
    const password = 'synthetic-registry-password/with spaces';
    const registry = `https://alex:${encodeURIComponent(password)}@registry.example.com/`;
    const encodedPassword = 'synthetic-encoded-password';
    const authSecret = 'synthetic-auth-secret';
    const authPair = `alex:${authSecret}`;
    const source = [
        `registry=${registry}`,
        `//registry.example.com/:_authToken=${token}`,
        '//legacy.example.com/:username=alex',
        `//legacy.example.com/:_password=${Buffer.from(encodedPassword).toString('base64')}`,
        `//basic.example.com/:_auth=${Buffer.from(authPair).toString('base64')}`,
        '',
    ].join('\n');
    const packageJson = JSON.stringify({ ...NPM_TOOL_PROJECT, devDependencies: { prettier: '3.8.1' } });
    const previous = packageJson;
    const lockfile = JSON.stringify({
        workspaces: { '': { devDependencies: { prettier: '3.8.1' } } },
    });
    await createFileTree(sandbox.path, {
        '.npmrc': source,
        'package.json': '{"private":true,"packageManager":"bun@1.4.2"}\n',
        [GSPOT_PATHS.npmProject]: previous,
        [`${GSPOT_FOLDER}/bun.lock`]: lockfile,
        'gspot.toml': buildSandboxSettings([]),
    });
    using session = await openSession(sandbox.path);
    const failure = {
        stdout: `Downloading ${registry}private-check-tool\n${password}\n${token}\n${encodedPassword}\n${authPair}`,
        stderr: `${refusal} from ${registry}private-check-tool`,
    };
    using _bun = fakeCommands('mise', (command) =>
        Promise.resolve(
            command.at(-1) === '--version'
                ? { code: 0, stdout: '1.4.2\n', stderr: '', end: 'exited', duration: 1 }
                : { code: 1, ...failure, end: 'exited', duration: 1 },
        ),
    );
    const install = await buildNpmToolInstall(session);
    const installationError = await captureRejection(installNpmTools(install));
    expect(installationError).toMatchObject({ name: 'GspotError', code: 'install' });
    for (const secret of [password, encodeURIComponent(password), token, encodedPassword, authSecret])
        expect(installationError.message).not.toContain(secret);
    expect(installationError.message).toContain(`${refusal} from https://[redacted]@registry.example.com/`);
});

test('a cached lockfile that holds registry credentials is refused', async () => {
    await using sandbox = await createGitSandbox({});
    const error = await captureLockfileRefusal(sandbox.path, CREDENTIAL_PACKAGE_JSON, CREDENTIAL_LOCKFILE);
    expect(error).toMatchObject({ code: 'install', message: NPM_LOCKFILE_CREDENTIAL_MESSAGE });
});

test('a lockfile that the package manager writes with registry credentials is refused and the saved one stays', async () => {
    await using sandbox = await createGitSandbox({});
    using _bun = fakeCommands('mise', async (command, options) => {
        if (command.at(-1) !== '--version') await writeFile(join(options.cwd, 'bun.lock'), CREDENTIAL_LOCKFILE);
        const stdout = command.at(-1) === '--version' ? '1.4.2\n' : '';
        return { code: 0, stdout, stderr: '', end: 'exited', duration: 1 };
    });
    const saved = JSON.stringify({ workspaces: { '': { devDependencies: { prettier: '3.8.0' } } } });
    const error = await captureLockfileRefusal(
        sandbox.path,
        JSON.stringify({ ...NPM_TOOL_PROJECT, devDependencies: { prettier: '3.8.0' } }),
        saved,
    );
    expect(error).toMatchObject({ code: 'install', message: LOCKFILE_CREDENTIAL_MESSAGE });
    expect(await readFile(join(sandbox.path, `${GSPOT_FOLDER}/bun.lock`), 'utf8')).toBe(saved);
});

test('a lockfile that npm writes with registry credentials in its one run is deleted, and the install fails', async () => {
    await using sandbox = await createGitSandbox({
        '.npmrc': `registry=https://registry.example.com/\n//registry.example.com/:_authToken=${CREDENTIAL_TOKEN}\n`,
        'package.json': '{"private":true,"packageManager":"npm@11.19.0"}',
        'gspot.toml': buildSandboxSettings([]),
        [GSPOT_PATHS.npmProject]: CREDENTIAL_PACKAGE_JSON,
    });
    using _npm = fakeCommands('mise', async (command, options) => {
        if (command.at(-1) !== '--version')
            await writeFile(join(options.cwd, 'package-lock.json'), CREDENTIAL_LOCKFILE);
        const stdout = command.at(-1) === '--version' ? '11.19.0\n' : '';
        return { code: 0, stdout, stderr: '', end: 'exited', duration: 1 };
    });
    const install = await buildNpmToolInstall(await openSession(sandbox.path));
    const error = await captureRejection(installUnlockedNpmTools(install));
    expect(error).toMatchObject({ name: 'GspotError', code: 'install' });
    expect(existsSync(join(sandbox.path, GSPOT_FOLDER, 'package-lock.json'))).toBe(false);
});
