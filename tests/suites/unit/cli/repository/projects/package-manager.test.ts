import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { TRACKED_SOURCE } from '#tests/config/repository/files.ts';
import { listTrackedPaths } from '#cli/repository/files/tracked.ts';
import { readTestRepository } from '#tests/setup/cli/repository.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { detectPackageManager, buildFrozenInstallCommand } from '#cli/repository/projects/package-manager.ts';

import {
    IGNORED_LOCKFILE,
    PACKAGE_MANAGER_PIN_CASES,
    REFUSED_PACKAGE_MANAGER_PINS,
} from '#tests/config/repository/projects.ts';

test.each([...PACKAGE_MANAGER_PIN_CASES])(
    '%s names the package manager and its version',
    async (_, files, expected) => {
        await using sandbox = await createGitSandbox(files);

        const { name, version } = detectPackageManager(sandbox.path, [], []);
        expect([name, version]).toStrictEqual(expected.split('@'));
    },
);

test.each([...REFUSED_PACKAGE_MANAGER_PINS])(
    'a package manager pin gspot cannot use is refused with its field and written value: $written',
    async ({ written, field, packageJson }) => {
        await using sandbox = await createGitSandbox({ 'package.json': packageJson });

        const error = await captureRejection(Promise.try(() => detectPackageManager(sandbox.path, [], [])));
        expect(error).toMatchObject({ name: 'GspotError', code: 'install' });
        expect(error.message).toContain(`"${written}"`);
        expect(error.message).toContain(field);
    },
);

test('a tracked lockfile beside a nested package selects its manager when the root names none', async () => {
    await using sandbox = await testdir({
        'apps/admin/package.json': '{"private":true}',
        'web/package.json': '{"private":true}',
        'web/pnpm-lock.yaml': 'lockfileVersion: "9.0"\n',
    });
    const files = ['web/package.json', 'apps/admin/package.json'].map((path) => ({ path, ...TRACKED_SOURCE }));
    const trackedPaths = ['web/package.json', 'web/pnpm-lock.yaml', 'apps/admin/package.json'];
    expect(detectPackageManager(sandbox.path, trackedPaths, files)).toStrictEqual({ name: 'pnpm' });
});

test('a tracked lockfile selects its manager, and an ignored lockfile beside it does not', async () => {
    await using sandbox = await createGitSandbox(IGNORED_LOCKFILE.files, { commit: true });
    const repository = await readTestRepository(sandbox.path);
    expect(detectPackageManager(sandbox.path, listTrackedPaths(repository), repository.files)).toStrictEqual(
        IGNORED_LOCKFILE.packageManager,
    );
});

test('with no pin and no lockfile, the package manager is npm', async () => {
    await using sandbox = await testdir({ 'package.json': '{"private":true}' });
    expect(detectPackageManager(sandbox.path, [], [])).toStrictEqual({ name: 'npm' });
});

test('the nested package nearest the root selects the package manager, in any order of the files', async () => {
    await using sandbox = await testdir({
        'apps/web/package.json': '{"private":true,"packageManager":"npm@99.0.0"}',
        'other/package.json': '{"private":true,"packageManager":"npm@11.19.0"}',
    });
    const files = ['apps/web/package.json', 'other/package.json'].map((path) => ({ path, ...TRACKED_SOURCE }));
    expect(detectPackageManager(sandbox.path, [], files)).toMatchObject({ name: 'npm', version: '11.19.0' });
});

test('a yarn.lock installs with --immutable from Yarn 2 on, and another lockfile ignores the version', () => {
    expect(buildFrozenInstallCommand('yarn.lock', undefined)).toStrictEqual(['yarn', 'install', '--frozen-lockfile']);
    expect(buildFrozenInstallCommand('yarn.lock', '1.22.0')).toStrictEqual(['yarn', 'install', '--frozen-lockfile']);
    expect(buildFrozenInstallCommand('yarn.lock', '2.0.0')).toStrictEqual(['yarn', 'install', '--immutable']);
    expect(buildFrozenInstallCommand('pnpm-lock.yaml', '9.0.0')).toStrictEqual([
        'pnpm',
        'install',
        '--frozen-lockfile',
    ]);
});
