import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { testdir } from 'testdirs';
import { realpathSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { rm, writeFile } from 'node:fs/promises';
import { GSPOT_INSTALL } from '#cli/config/manifests.ts';
import { readMiseBinPaths } from '#cli/tools/programs/mise.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { interruptCommand } from '#tests/setup/system/processes.ts';
import { fakeCommands, fakeExecutableLookup } from '#tests/setup/system/fakes.ts';
import { MISE_PROJECT_MESSAGE, MISE_STALE_PROJECT_MESSAGE } from '#cli/config/tools/mise.ts';

test('mise reads the tool project for one call only while it is the generated one with no other mise file', async () => {
    const project = '[tools]\nshfmt = "3.12.0"\n';
    await using sandbox = await testdir({ '.gspot/mise.toml': project });
    const root = realpathSync(sandbox.path);
    using _lookup = fakeExecutableLookup((name) => (name === 'mise' ? join(root, 'bin/mise') : undefined));
    using spawn = fakeCommands('mise', () =>
        Promise.resolve({ code: 0, stdout: '/mise/installs/shfmt/3.12.0\n', stderr: '', end: 'exited', duration: 1 }),
    );
    const query = { timeoutSeconds: 1, project, rerun: GSPOT_INSTALL };
    expect(await readMiseBinPaths(sandbox.path, ['shfmt'], query)).toStrictEqual({
        paths: ['/mise/installs/shfmt/3.12.0'],
    });
    expect(spawn.mock.calls.map(([, options]) => options.env)).toMatchObject([
        { MISE_TRUSTED_CONFIG_PATHS: join(root, '.gspot/mise.toml'), MISE_CEILING_PATHS: root },
    ]);
    await writeFile(join(sandbox.path, '.gspot/mise.local.toml'), '[env]\n');
    expect(await readMiseBinPaths(sandbox.path, ['shfmt'], query)).toStrictEqual({
        paths: [],
        failure: MISE_PROJECT_MESSAGE.replace('<command>', () => GSPOT_INSTALL),
    });
    await rm(join(sandbox.path, '.gspot/mise.local.toml'));
    await writeFile(join(sandbox.path, '.gspot/mise.toml'), `${project}[env]\n`);
    expect(await readMiseBinPaths(sandbox.path, ['shfmt'], query)).toStrictEqual({
        paths: [],
        failure: MISE_STALE_PROJECT_MESSAGE.replace('<command>', () => GSPOT_INSTALL),
    });
    expect(spawn).toHaveBeenCalledTimes(1);
});

test('a failed mise call gives its exit code and its error', async () => {
    const project = '[tools]\nshfmt = "3.12.0"\n';
    await using sandbox = await testdir({ '.gspot/mise.toml': project });
    using _lookup = fakeExecutableLookup((name) => (name === 'mise' ? join(tmpdir(), 'mise') : null));
    using _spawn = fakeCommands('mise', () =>
        Promise.resolve({ code: 3, stdout: '', stderr: 'mise ERROR the disk is full\n', end: 'exited', duration: 1 }),
    );
    const paths = await readMiseBinPaths(sandbox.path, ['shfmt'], { timeoutSeconds: 1, project, rerun: GSPOT_INSTALL });
    expect(paths).toStrictEqual({
        paths: [],
        failure: expect.stringContaining('mise ERROR the disk is full') as string,
    });
    expect(paths.failure).toMatch(/\b3\b/u);
});

test('canceling the mise probe stops its child before discovery finishes', async () => {
    const controller = new AbortController();
    const project = '[tools]\nshfmt = "3.12.0"\n';
    await using sandbox = await testdir({ '.gspot/mise.toml': project });
    using lookup = fakeExecutableLookup((name) => (name === 'mise' ? join(sandbox.path, 'bin/mise') : null));
    using spawn = fakeCommands('mise', (_command, options) => interruptCommand(controller, options));
    const error = await captureRejection(
        readMiseBinPaths(sandbox.path, ['shfmt'], {
            timeoutSeconds: 20,
            project,
            rerun: GSPOT_INSTALL,
            cancelSignal: controller.signal,
        }),
    );
    expect(error.message).toBe('Interrupted probe');
    expect(spawn).toHaveBeenCalledTimes(1);
    expect(await spawn.mock.results[0]?.value).toMatchObject({ end: 'canceled' });
});
