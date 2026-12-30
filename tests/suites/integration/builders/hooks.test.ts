import { existsSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { join, dirname } from 'node:path';
import { testdir, createFileTree } from 'testdirs';
import { openSession } from '#cli/engine/session.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { chmod, mkdir, writeFile } from 'node:fs/promises';
import { isWindows } from '#tests/setup/system/platform.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { buildGeneratedFiles } from '#cli/generation/generate.ts';
import { HOOKS_SETTINGS } from '#tests/config/setup/sandboxes.ts';
import { buildHookFiles } from '#cli/generation/builders/hooks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { selectStartRunner } from '#cli/repository/projects/runner.ts';
import { START_COMMANDS } from '#tests/config/setup/configurations.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { LFS_TRACKED_FILES } from '#tests/config/integration/languages.ts';
import { readCallRecords, writeProgramCommand } from '#tests/setup/system/programs.ts';

test.each(START_COMMANDS.filter(({ manager }) => manager !== 'yarn'))(
    'a $manager hook names $program and the Git client PATH when $program is missing',
    async ({ program, packageManager }) => {
        await using sandbox = await createGitSandbox({});
        if (packageManager !== undefined)
            await writeFile(
                join(sandbox.path, 'package.json'),
                JSON.stringify({
                    packageManager,
                    devDependencies: { '@gspothq/cli': '0.0.0-test' },
                }),
            );
        const hook = buildHookFiles(selectStartRunner(sandbox.path, []), ['pre-commit'], { hasLfsFiles: false })[0]!;
        const path = join(sandbox.path, 'pre-commit');
        await writeFile(path, hook.content);
        const searchPath = join(sandbox.path, "empty 'quoted' $(untouched)");
        const result = await spawnCommand(
            [Bun.which('sh')!, '-c', 'PATH=$1; export PATH; . "$2"', '--', searchPath, path],
            {
                cwd: sandbox.path,
                stdin: '',
            },
        );
        expect(result.code, result.stdout + result.stderr).toBe(2);
        expect(result.stderr).toContain(program);
        expect(result.stderr).toContain(searchPath);
    },
);

test.each(START_COMMANDS.filter(({ manager }) => manager !== 'mise'))(
    'a $manager hook with no gspot in the project names the installation steps before it starts a global gspot',
    async ({ manager, program, packageManager }) => {
        await using sandbox = await createGitSandbox({
            'package.json': JSON.stringify({ packageManager, devDependencies: { '@gspothq/cli': '0.0.0-test' } }),
        });
        const hook = buildHookFiles(selectStartRunner(sandbox.path, []), ['pre-commit'], { hasLfsFiles: false })[0]!;
        const path = join(sandbox.path, 'pre-commit');
        await writeFile(path, hook.content);
        const log = join(sandbox.path, 'calls.jsonl');
        const bin = await writeProgramCommand(sandbox.path, `bin/${program}`, 'fakes/tool', '--record', log);
        const result = await spawnCommand([Bun.which('sh')!, path], {
            cwd: sandbox.path,
            env: { PATH: bin },
            stdin: '',
        });
        expect(result.code, result.stdout + result.stderr).toBe(2);
        expect(result.stderr).toContain(`${manager} install`);
        expect(existsSync(log)).toBe(false);
    },
);

test("a yarn hook in a Plug'n'Play project starts gspot without node_modules", async () => {
    const { program, packageManager, prefix } = START_COMMANDS.find(({ manager }) => manager === 'yarn')!;
    await using sandbox = await createGitSandbox({
        'package.json': JSON.stringify({ packageManager, devDependencies: { '@gspothq/cli': '0.0.0-test' } }),
        '.pnp.cjs': '',
    });
    const hook = buildHookFiles(selectStartRunner(sandbox.path, []), ['pre-commit'], { hasLfsFiles: false })[0]!;
    const path = join(sandbox.path, 'pre-commit');
    await writeFile(path, hook.content);
    const log = join(sandbox.path, 'calls.jsonl');
    const bin = await writeProgramCommand(sandbox.path, `bin/${program}`, 'fakes/tool', '--record', log, '--');
    const result = await spawnCommand([Bun.which('sh')!, path], {
        cwd: sandbox.path,
        env: { PATH: bin },
        stdin: '',
    });
    expect(result.code, result.stdout + result.stderr).toBe(0);
    const calls = await readCallRecords(log);
    expect(calls.map((call) => call.arguments)).toStrictEqual([[...prefix, 'check', '--staged', '--only', 'commit']]);
});

test('with Git LFS, the pre-push hook gives its input to gspot and then to git lfs, and the other LFS hooks run git lfs', async () => {
    await using sandbox = await createGitSandbox(
        { 'gspot.toml': buildSandboxSettings([], { tables: HOOKS_SETTINGS }), ...LFS_TRACKED_FILES },
        { commit: true },
    );
    const hooks = buildGeneratedFiles(await openSession(sandbox.path)).files.filter((file) =>
        file.path.startsWith(`${GSPOT_PATHS.hooks}/`),
    );
    expect(hooks.map((file) => file.path)).toStrictEqual(
        ['commit-msg', 'post-checkout', 'post-commit', 'post-merge', 'pre-commit', 'pre-push'].map(
            (name) => `${GSPOT_PATHS.hooks}/${name}`,
        ),
    );
    const log = join(sandbox.path, 'calls.jsonl');
    const recorder = ['--record', log, '--stdin', '--'];
    const bin = await writeProgramCommand(sandbox.path, 'bin/git', 'fakes/tool', ...recorder, 'git');
    await writeProgramCommand(sandbox.path, 'bin/git-lfs', 'fakes/tool', ...recorder, 'git-lfs');
    await writeProgramCommand(sandbox.path, 'bin/mise', 'fakes/tool', ...recorder, 'mise');
    await writeProgramCommand(sandbox.path, 'bin/cat', 'fakes/tool', '--copy-stdin');
    const environment = { PATH: bin };
    for (const hook of hooks) {
        const path = join(sandbox.path, hook.path);
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, hook.content);
        await chmod(path, 0o755);
    }
    const hookRunner = isWindows ? [Bun.which('sh')!] : [];

    const pushHook = join(sandbox.path, GSPOT_PATHS.hooks, 'pre-push');
    const checkoutHook = join(sandbox.path, GSPOT_PATHS.hooks, 'post-checkout');
    const input = 'refs/heads/main 123 refs/heads/main 456\n';
    const pushed = await spawnCommand([...hookRunner, pushHook, 'origin', 'url'], {
        cwd: sandbox.path,
        env: environment,
        stdin: input,
    });
    expect(pushed.code, pushed.stdout + pushed.stderr).toBe(0);
    const checkedOut = await spawnCommand([...hookRunner, checkoutHook, 'a', 'b', '1'], {
        cwd: sandbox.path,
        env: environment,
        stdin: '',
    });
    expect(checkedOut.code, checkedOut.stdout + checkedOut.stderr).toBe(0);
    expect(await readCallRecords(log)).toMatchObject([
        {
            arguments: ['mise', 'exec', '--', 'gspot', 'check', '--hook', 'pre-push', '--', 'origin', 'url'],
            stdin: input,
        },
        { arguments: ['git', 'lfs', 'pre-push', 'origin', 'url'], stdin: input },
        { arguments: ['git', 'lfs', 'post-checkout', 'a', 'b', '1'], stdin: '' },
    ]);
});

test('with Git LFS, a pre-push hook whose checks fail uploads nothing', async () => {
    await using sandbox = await createGitSandbox(
        { 'gspot.toml': buildSandboxSettings([], { tables: HOOKS_SETTINGS }), ...LFS_TRACKED_FILES },
        { commit: true },
    );
    const hook = buildGeneratedFiles(await openSession(sandbox.path)).files.find(
        (file) => file.path === `${GSPOT_PATHS.hooks}/pre-push`,
    )!;
    const path = join(sandbox.path, hook.path);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, hook.content);
    await chmod(path, 0o755);
    const log = join(sandbox.path, 'calls.jsonl');
    const recorder = ['--record', log, '--stdin'];
    const bin = await writeProgramCommand(sandbox.path, 'bin/git-lfs', 'fakes/tool', ...recorder, '--', 'git-lfs');
    await writeProgramCommand(sandbox.path, 'bin/git', 'fakes/tool', ...recorder, '--', 'git');
    await writeProgramCommand(sandbox.path, 'bin/mise', 'fakes/tool', ...recorder, '--exit', '1', '--', 'mise');
    await writeProgramCommand(sandbox.path, 'bin/cat', 'fakes/tool', '--copy-stdin');
    const hookRunner = isWindows ? [Bun.which('sh')!] : [];
    const pushed = await spawnCommand([...hookRunner, path, 'origin', 'url'], {
        cwd: sandbox.path,
        env: { PATH: bin },
        stdin: 'refs/heads/main 123 refs/heads/main 456\n',
    });
    expect(pushed.code, pushed.stdout + pushed.stderr).toBe(1);
    const calls = await readCallRecords(log);
    expect(calls.map(({ arguments: called }) => called[0])).toStrictEqual(['mise']);
});

test.each(['pre-push', 'post-merge'])('%s exits before reading input when git-lfs is absent', async (name) => {
    await using sandbox = await testdir();
    const hook = buildHookFiles(selectStartRunner(sandbox.path, []), ['pre-push'], { hasLfsFiles: true }).find(
        ({ path }) => path.endsWith(`/${name}`),
    )!;
    await createFileTree(sandbox.path, { [hook.path]: hook.content });
    const path = join(sandbox.path, hook.path);
    await chmod(path, 0o755);
    const readMarker = join(sandbox.path, 'read-input');
    const bin = await writeProgramCommand(sandbox.path, 'bin/cat', 'fakes/tool', '--mark', readMarker);
    const command = isWindows ? [Bun.which('sh')!, path, '0'] : [path, '0'];
    const missing = await spawnCommand(command, {
        cwd: sandbox.path,
        env: { PATH: bin },
        stdin: '',
    });
    expect(existsSync(readMarker)).toBe(false);
    expect(missing.code, missing.stdout + missing.stderr).toBe(2);
    expect(missing.stderr).toContain('git lfs install --skip-repo');
});
