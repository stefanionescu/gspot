import { existsSync } from 'node:fs';
import * as filesystem from 'node:fs';
import { join, dirname } from 'node:path';
import { test, spyOn, expect } from 'bun:test';
import { testdir, createFileTree } from 'testdirs';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { isWindows } from '#tests/setup/system/platform.ts';
import { copyRevision } from '#cli/engine/copies/revision.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { DEPENDENCY_REVISION_NOTE } from '#cli/config/engine.ts';
import { commitAll, runGitStep } from '#tests/setup/system/git.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { BUILT_MODULE, VALUE_ONE_LINE } from '#tests/config/engine/run.ts';
import { copyDependencies, listDependencyFolders } from '#cli/engine/copies/dependencies.ts';
import { lstat, mkdir, unlink, symlink, readFile, realpath, writeFile } from 'node:fs/promises';

test('an index copy links installed packages and redirects workspace links into the copy', async () => {
    await using sandbox = await testdir({
        'package.json': '{"workspaces":["packages/*"]}',
        'bun.lock': '{}',
        'packages/one/package.json': '{"name":"one"}',
        'packages/two/package.json': '{"name":"two"}',
        'node_modules/root/value.js': 'export const value = 1;',
        'packages/two/node_modules/owned/value.js': 'export const value = 2;',
        '.gitignore': 'node_modules/\n',
    });

    await symlink('../packages/two/node_modules/owned', join(sandbox.path, 'node_modules/owned'), 'dir');
    runGitStep(sandbox.path, ['init']);
    runGitStep(sandbox.path, ['add', '.']);
    using copy = await copyRevision(sandbox.path, { kind: 'index' });
    expect(await realpath(join(copy.path, 'node_modules/owned'))).toBe(
        await realpath(join(sandbox.path, 'packages/two/node_modules/owned')),
    );

    await unlink(join(sandbox.path, 'node_modules/owned'));
    await symlink(sandbox.path, join(sandbox.path, 'node_modules/owned'), 'dir');
    using workspace = await copyRevision(sandbox.path, { kind: 'index' });
    expect(await realpath(join(workspace.path, 'node_modules/owned'))).toBe(await realpath(workspace.path));
});

test('a workspace bin into untracked build output is left out of the copy', async () => {
    await using sandbox = await testdir({
        'package.json': '{"workspaces":["packages/*"]}',
        'bun.lock': '{}',
        'packages/cli/package.json': '{"name":"cli","bin":{"cli":"dist/cli.js"}}',
        'packages/cli/dist/cli.js': 'console.log(1);',
        '.gitignore': 'node_modules/\ndist/\n',
    });

    await mkdir(join(sandbox.path, 'node_modules/.bin'), { recursive: true });
    await symlink('../packages/cli', join(sandbox.path, 'node_modules/cli'), 'dir');
    await symlink('../cli/dist/cli.js', join(sandbox.path, 'node_modules/.bin/cli'));
    runGitStep(sandbox.path, ['init']);
    runGitStep(sandbox.path, ['add', '.']);
    using copy = await copyRevision(sandbox.path, { kind: 'index' });
    const bin = await captureRejection(lstat(join(copy.path, 'node_modules/.bin/cli')));
    const copied = { package: existsSync(join(copy.path, 'node_modules/cli/package.json')), bin };
    expect(copied).toMatchObject({ package: true, bin: { code: 'ENOENT' } });
});

test('a dot folder of node_modules reaches the copy only when it holds an install of its own', async () => {
    await using sandbox = await testdir();
    await createFileTree(sandbox.path, {
        'package.json': '{}',
        'bun.lock': '{}',
        '.gitignore': 'node_modules/\n',
        'node_modules/example/index.js': 'export const value = 1;',
        'node_modules/.cache/entry.txt': 'cache',
        'node_modules/.tools/node_modules/tool/index.d.ts': 'export declare const tool: number;',
    });
    runGitStep(sandbox.path, ['init']);
    runGitStep(sandbox.path, ['add', '.']);
    using copy = await copyRevision(sandbox.path, { kind: 'index' });

    expect(existsSync(join(copy.path, 'node_modules/.cache'))).toBe(false);
    expect(await realpath(join(copy.path, 'node_modules/.tools/node_modules/tool'))).toBe(
        await realpath(join(sandbox.path, 'node_modules/.tools/node_modules/tool')),
    );
});

test.skipIf(!isWindows)(
    'a Windows dependency copy links folders and copies executable files without file symlinks',
    async () => {
        await using sandbox = await testdir({
            'source/node_modules/package/index.js': 'export {};',
            'target/.keep': '',
        });
        const root = join(sandbox.path, 'source');
        const target = join(sandbox.path, 'target');
        const names = ['eslint.cmd', 'eslint.ps1', 'eslint.exe'];
        await createFileTree(root, Object.fromEntries(names.map((name) => [`node_modules/.bin/${name}`, name])));
        await copyDependencies({ root, target, dependencies: ['node_modules'] });
        const packageStats = await lstat(join(target, 'node_modules/package'));
        expect(packageStats.isSymbolicLink()).toBe(true);
        expect(await realpath(join(target, 'node_modules/package'))).toBe(
            await realpath(join(root, 'node_modules/package')),
        );
        for (const name of names) {
            const copied = join(target, 'node_modules/.bin', name);
            const copiedStats = await lstat(copied);
            expect(copiedStats.isFile()).toBe(true);
            expect(await readFile(copied, 'utf8')).toBe(name);
        }
    },
);

test('a revision copy links each package of a nested .gspot/node_modules', async () => {
    await using sandbox = await testdir({
        'project/.gspot/package.json': '{}',
        'project/.gspot/bun.lock': '{}',
        'project/.gspot/node_modules/example/index.js': VALUE_ONE_LINE,
        '.gitignore': 'node_modules/\n',
    });

    runGitStep(sandbox.path, ['init']);
    runGitStep(sandbox.path, ['add', '.']);
    using copy = await copyRevision(sandbox.path, { kind: 'index' });
    const project = join(copy.path, 'project');
    const tools = await lstat(join(project, GSPOT_PATHS.nodeModules, 'example'));
    const copied = {
        linked: tools.isSymbolicLink(),
        source: await readFile(join(project, `${GSPOT_PATHS.nodeModules}/example/index.js`), 'utf8'),
    };
    expect(copied).toStrictEqual({ linked: true, source: VALUE_ONE_LINE });
});

test('revision copies link the installed Vale packages', async () => {
    await using sandbox = await testdir();
    const config = GSPOT_PATHS.valeConfig;
    const packagePath = `${GSPOT_PATHS.valePackages}/Example/rule.yml`;
    await createFileTree(sandbox.path, {
        [config]: 'StylesPath = ../../vale\nPackages = Example\n',
        [packagePath]: 'extends: existence\n',
        '.gitignore': `${GSPOT_PATHS.valePackages}/\n`,
    });
    runGitStep(sandbox.path, ['init']);
    runGitStep(sandbox.path, ['add', '.']);
    using copy = await copyRevision(sandbox.path, { kind: 'index' });
    expect(await realpath(join(copy.path, GSPOT_PATHS.valePackages))).toBe(
        await realpath(join(sandbox.path, GSPOT_PATHS.valePackages)),
    );
});

test('a copy leaves the virtual environment in the working tree and still checks its lockfile', async () => {
    await using sandbox = await testdir();
    const root = join(sandbox.path, "an author's project");
    await createFileTree(root, {
        '.gitignore': '.venv/\n',
        'pyproject.toml': '[project]\nname = "sample"\nversion = "0.0.0"\n',
        'source.py': 'selected = True\n',
        'uv.lock': 'version = 1\n',
        '.venv/pyvenv.cfg': `home = ${sandbox.path}\nversion_info = 3.12.2\n`,
        '.venv/bin/python': 'interpreter',
    });
    runGitStep(root, ['init']);
    runGitStep(root, ['add', '.']);
    using copy = await copyRevision(root, { kind: 'index' });
    const copied = {
        environment: existsSync(join(copy.path, '.venv')),
        source: await readFile(join(copy.path, 'source.py'), 'utf8'),
    };
    expect(copied).toStrictEqual({ environment: false, source: 'selected = True\n' });
    await writeFile(join(root, 'uv.lock'), 'version = 2\n');
    using changed = await copyRevision(root, { kind: 'index' });
    expect(changed.dependencyNote).toBe(DEPENDENCY_REVISION_NOTE);
});

test('cancellation waits for the dependency copies to finish before removing the copy and keeps installed files', async () => {
    const files = {
        '.gitignore': 'node_modules/\n',
        'package.json': '{"name":"sample","version":"1.0.0"}\n',
        'package-lock.json': '{"name":"sample","lockfileVersion":3,"packages":{}}\n',
        'source.js': 'export const value = 1;\n',
        'node_modules/item-0/value.js': 'export const value = 2;\n',
    };
    await using sandbox = await testdir(files);

    runGitStep(sandbox.path, ['init']);
    runGitStep(sandbox.path, ['add', '.']);
    const controller = new AbortController();
    const previous = filesystem.symlinkSync;
    let destination: string | undefined;
    using _copy = spyOn(filesystem, 'symlinkSync').mockImplementation((target, path, type) => {
        destination = dirname(String(path));
        previous(target, path, type);
        controller.abort(new Error('Canceled dependency copy'));
    });

    const cancelError = await captureRejection(copyRevision(sandbox.path, { kind: 'index' }, controller.signal));
    expect(cancelError.message).toBe('Canceled dependency copy');
    expect(existsSync(destination!)).toBe(false);
    expect(await readFile(join(sandbox.path, 'node_modules/item-0/value.js'), 'utf8')).toBe(
        files['node_modules/item-0/value.js'],
    );
});

test('a package.json checked out with CRLF matches its LF blob in the index copy when Git converts line endings', async () => {
    await using sandbox = await createGitSandbox({
        'package.json': '{\n    "name": "crlf"\n}\n',
        'bun.lock': '{}\n',
        '.gitignore': 'node_modules/\n',
        'node_modules/example/index.js': VALUE_ONE_LINE,
    });

    runGitStep(sandbox.path, ['config', 'core.autocrlf', 'true']);
    runGitStep(sandbox.path, ['add', '.']);
    await writeFile(join(sandbox.path, 'package.json'), '{\r\n    "name": "crlf"\r\n}\r\n');
    using copy = await copyRevision(sandbox.path, { kind: 'index' });
    const source = await readFile(join(copy.path, 'node_modules/example/index.js'), 'utf8');
    expect(source).toBe(VALUE_ONE_LINE);
    expect(copy.dependencyNote).toBeUndefined();
    await writeFile(join(sandbox.path, 'package.json'), '{\r\n    "name": "changed"\r\n}\r\n');
    using changed = await copyRevision(sandbox.path, { kind: 'index' });
    expect(changed.dependencyNote).toBe(DEPENDENCY_REVISION_NOTE);
    expect(await readFile(join(changed.path, 'node_modules/example/index.js'), 'utf8')).toBe(VALUE_ONE_LINE);
});

test('changed compiler settings omit declaration copies and leave a dependency note', async () => {
    await using sandbox = await createGitSandbox({
        '.gitignore': 'types/\n',
        'tsconfig.json': '{"extends":"./compiler.json","include":["types/**/*.d.ts"]}',
        'compiler.json': '{"compilerOptions":{"strict":true}}',
        'types/generated.d.ts': 'declare const generated: string;',
    });
    runGitStep(sandbox.path, ['add', '.']);
    await writeFile(join(sandbox.path, 'tsconfig.json'), '{broken');
    using broken = await copyRevision(sandbox.path, { kind: 'index' });
    expect(existsSync(join(broken.path, 'types/generated.d.ts'))).toBe(false);
    expect(broken.dependencyNote).toBe(DEPENDENCY_REVISION_NOTE);
    runGitStep(sandbox.path, ['checkout', '--', 'tsconfig.json']);
    await writeFile(join(sandbox.path, 'compiler.json'), '{"compilerOptions":{"strict":false}}');
    using changed = await copyRevision(sandbox.path, { kind: 'index' });
    expect(existsSync(join(changed.path, 'types/generated.d.ts'))).toBe(false);
    expect(changed.dependencyNote).toBe(DEPENDENCY_REVISION_NOTE);
});

test('an index copy clones an ignored declaration file that a tsconfig includes, and nothing outside the repository', async () => {
    const files = {
        'project/.gitignore': 'types/generated.d.ts\n',
        'project/tsconfig.json': '{"include":["src/**/*.ts","types/*.d.ts","../outside.d.ts"]}',
        'project/src/main.ts': 'export const value = 1;\n',
        'project/types/generated.d.ts': 'declare const generated: string;\n',
        'project/types/kept.d.ts': 'declare const kept: number;\n',
        'outside.d.ts': 'declare const outside: boolean;\n',
    };
    await using sandbox = await testdir(files);
    const root = join(sandbox.path, 'project');
    runGitStep(root, ['init']);
    runGitStep(root, ['add', '.']);
    using copy = await copyRevision(root, { kind: 'index' });
    expect(await readFile(join(copy.path, 'types/generated.d.ts'), 'utf8')).toBe(files['project/types/generated.d.ts']);
    expect(existsSync(join(copy.path, 'outside.d.ts'))).toBe(false);
});

test('an index copy clones the ignored build output that a package.json names in files', async () => {
    await using sandbox = await createGitSandbox({
        'package.json': '{"name":"lib","files":["dist"]}',
        '.gitignore': 'dist/\n',
        'dist/index.js': BUILT_MODULE,
    });
    runGitStep(sandbox.path, ['add', '.']);
    using copy = await copyRevision(sandbox.path, { kind: 'index' });
    expect(await readFile(join(copy.path, 'dist/index.js'), 'utf8')).toBe(BUILT_MODULE);
    await writeFile(join(sandbox.path, 'package.json'), '{"name":"lib"}');
    runGitStep(sandbox.path, ['add', 'package.json']);
    using withoutFiles = await copyRevision(sandbox.path, { kind: 'index' });
    expect(existsSync(join(withoutFiles.path, 'dist/index.js'))).toBe(false);
});

test('a copy keeps tracked dependencies as the revision holds them', async () => {
    await using sandbox = await createGitSandbox({
        '.gitignore': 'app/node_modules/\n',
        'app/package.json': '{}',
        'app/node_modules/ignored/index.js': 'export const value = 1;',
        'package.json': '{}',
        'node_modules/tracked/index.js': 'export const value = 2;',
    });
    runGitStep(sandbox.path, ['add', '.']);
    using copy = await copyRevision(sandbox.path, { kind: 'index' });
    const tracked = await lstat(join(copy.path, 'node_modules/tracked/index.js'));
    expect(tracked.isSymbolicLink()).toBe(false);
});

test('a copy with checked paths clones the ignored declarations of only the tsconfig files whose folder holds one', async () => {
    await using sandbox = await createGitSandbox({
        '.gitignore': '*.gen.d.ts\n',
        'site/tsconfig.json': '{"include":["src/**/*.ts","types.gen.d.ts"]}',
        'site/types.gen.d.ts': 'declare const site: string;\n',
        'site/src/page.ts': 'export const page = 1;\n',
        'tools/tsconfig.json': '{"include":["src/**/*.ts","types.gen.d.ts"]}',
        'tools/types.gen.d.ts': 'declare const tools: string;\n',
        'tools/src/main.ts': 'export const main = 1;\n',
    });
    commitAll(sandbox.path);
    using checked = await copyRevision(sandbox.path, { kind: 'index', paths: ['site/src/page.ts'] });
    expect(existsSync(join(checked.path, 'site/types.gen.d.ts'))).toBe(true);
    expect(existsSync(join(checked.path, 'tools/types.gen.d.ts'))).toBe(false);
    using every = await copyRevision(sandbox.path, { kind: 'index' });
    expect(existsSync(join(every.path, 'tools/types.gen.d.ts'))).toBe(true);
});

test('a missing child install leaves just the hoisted dependency folder in the copy', async () => {
    await using sandbox = await testdir({ 'node_modules/zod/index.js': '', 'app/source.ts': '' });
    await symlink('missing', join(sandbox.path, 'app/node_modules'), 'dir');
    expect(listDependencyFolders(sandbox.path, ['app', '', '.'])).toStrictEqual(['.']);
});
