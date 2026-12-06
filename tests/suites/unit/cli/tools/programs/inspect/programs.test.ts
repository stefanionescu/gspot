import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { getTool } from '#cli/manifests/tools.ts';
import { existsSync, realpathSync } from 'node:fs';
import { testdir, createFileTree } from 'testdirs';
import type { Tool } from '#cli/types/manifests.ts';
import type { ToolSearch } from '#cli/types/tools.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { fakeNpmPackage } from '#tests/setup/cli/tools.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { packageJsonSchema } from '#cli/schemas/parsers.ts';
import { isWindows } from '#tests/setup/system/platform.ts';
import { parseJsonFile } from '#cli/parsers/formats/json.ts';
import { unlink, symlink, readFile } from 'node:fs/promises';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { fakeExecutableLookup } from '#tests/setup/system/fakes.ts';
import { executableLayout } from '#cli/system/processes/programs.ts';
import { writeProgramCommand } from '#tests/setup/system/programs.ts';
import { TOOL_SEARCH_DEFAULTS } from '#tests/config/tools/programs.ts';
import { linkTypescript } from '#tests/setup/sandboxes/node-modules.ts';
import { overrideEnvironment } from '#tests/setup/system/environment.ts';
import { readUncachedToolInspection } from '#cli/tools/programs/inspect.ts';

test('tool inspection finds the project compiler, and the repository compiler from a copy', async () => {
    await using sandbox = await testdir({
        'work/package.json': '{"private":true}',
        'snapshot/.gspot/package.json': '{}',
    });

    const work = join(sandbox.path, 'work');
    const snapshot = join(sandbox.path, 'snapshot');
    await linkTypescript(join(work, GSPOT_PATHS.nodeModules));
    await linkTypescript(join(work, 'node_modules'));
    const compiler = getTool(readConfigurations().values(), 'tsc');
    const projectPath = join(work, 'node_modules/typescript/package.json');
    const project = parseJsonFile(projectPath, await readFile(projectPath, 'utf8'), packageJsonSchema);
    const workSearch: ToolSearch = {
        ...TOOL_SEARCH_DEFAULTS,
        root: work,
        toolCache: { root: realpathSync(work), sources: new Map(), texts: new WeakMap(), values: new Map() },
    };
    expect(await readUncachedToolInspection(workSearch, compiler)).toMatchObject({
        state: 'system',
        found: project.version,
        path: join(work, 'node_modules/.bin', isWindows ? 'tsc.exe' : 'tsc'),
    });
    const snapshotSearch: ToolSearch = {
        ...TOOL_SEARCH_DEFAULTS,
        root: snapshot,
        toolCache: { root: realpathSync(snapshot), sources: new Map(), texts: new WeakMap(), values: new Map() },
        toolsRoot: work,
    };
    expect(await readUncachedToolInspection(snapshotSearch, compiler)).toMatchObject({
        state: 'system',
        found: project.version,
        path: join(work, 'node_modules/.bin', isWindows ? 'tsc.exe' : 'tsc'),
    });
});

test('a mise-pinned program in the repository node_modules or .venv is missing and does not run', async () => {
    await using sandbox = await testdir();
    const tool = getTool(readConfigurations().values(), 'gitleaks');
    const version = ['--line', tool.version!];
    await writeProgramCommand(
        sandbox.path,
        'node_modules/.bin/gitleaks',
        'fakes/tool',
        '--write',
        'npm-ran=',
        ...version,
    );
    const venv = join('.venv', executableLayout.environmentFolder, `gitleaks${executableLayout.environmentSuffix}`);
    await writeProgramCommand(sandbox.path, venv, 'fakes/tool', '--write', 'venv-ran=', ...version);
    using _which = fakeExecutableLookup(null);
    const search: ToolSearch = {
        ...TOOL_SEARCH_DEFAULTS,
        root: sandbox.path,
        toolCache: { root: realpathSync(sandbox.path), sources: new Map(), texts: new WeakMap(), values: new Map() },
    };
    const inspection = await readUncachedToolInspection(search, tool);
    expect(inspection.state).toBe('missing');
    expect(existsSync(join(sandbox.path, 'npm-ran'))).toBe(false);
    expect(existsSync(join(sandbox.path, 'venv-ran'))).toBe(false);
});

test('a program on PATH wins over an unrelated mise shim', async () => {
    await using sandbox = await testdir();
    await writeProgramCommand(sandbox.path, 'active/tsc', 'fakes/tool', '--line', '0.0.0-test');
    await writeProgramCommand(sandbox.path, 'mise/shims/tsc', 'fakes/tool', '--line', '1.0.0');
    const active = join(sandbox.path, 'active', isWindows ? 'tsc.cmd' : 'tsc');
    using _environment = overrideEnvironment({ MISE_DATA_DIR: join(sandbox.path, 'mise') });
    using _which = fakeExecutableLookup(active);
    const search: ToolSearch = {
        ...TOOL_SEARCH_DEFAULTS,
        root: sandbox.path,
        toolCache: { root: realpathSync(sandbox.path), sources: new Map(), texts: new WeakMap(), values: new Map() },
    };
    const inspection = await readUncachedToolInspection(search, getTool(readConfigurations().values(), 'tsc'));
    expect(inspection.state).toBe('system');
    expect(inspection.path).toBe(active);
});

test('a tool project program linked outside the repository is refused before it runs', async () => {
    await using sandbox = await testdir();
    const root = join(sandbox.path, 'project');
    const binary = join(root, `${GSPOT_PATHS.nodeModules}/.bin/teller`);
    await createFileTree(root, { [`${GSPOT_PATHS.nodeModules}/.bin/.keep`]: '' });
    await writeProgramCommand(root, `${GSPOT_PATHS.nodeModules}/teller/run.sh`, 'fakes/tool', '--line', '1.2.3');
    const ranMarker = join(sandbox.path, 'outside/ran');
    await writeProgramCommand(
        sandbox.path,
        'outside/teller',
        'fakes/tool',
        '--write',
        `${ranMarker}=`,
        '--line',
        '1.2.3',
    );
    await symlink('../../../../outside/teller', binary);
    const tool: Tool = { name: 'teller', kind: 'program', version: '1.2.3', installers: {} };
    const search: ToolSearch = {
        ...TOOL_SEARCH_DEFAULTS,
        root,
        toolCache: { root: realpathSync(root), sources: new Map(), texts: new WeakMap(), values: new Map() },
    };
    const rejection = await captureRejection(readUncachedToolInspection(search, tool));
    expect(rejection).toMatchObject({ name: 'GspotError', code: 'filesystem' });
    expect(existsSync(ranMarker)).toBe(false);
    await unlink(binary);
    await symlink('../teller/run.sh', binary);
    const relinkedSearch: ToolSearch = {
        ...search,
        toolCache: { root: realpathSync(root), sources: new Map(), texts: new WeakMap(), values: new Map() },
    };
    expect(await readUncachedToolInspection(relinkedSearch, tool)).toMatchObject({ state: 'ok' });
});

test('a missing npm tool does not fall back to the program in the repository node_modules', async () => {
    await using sandbox = await testdir();
    await createFileTree(sandbox.path, {
        'node_modules/teller/package.json': JSON.stringify({ name: 'teller', version: '5.0.1' }),
    });
    await writeProgramCommand(
        sandbox.path,
        'node_modules/.bin/teller',
        'fakes/tool',
        '--write',
        'fallback-ran=',
        '--line',
        '5.0.1',
    );
    const tool: Tool = {
        name: 'teller',
        kind: 'program',
        version: '5.0.1',
        installers: { npm: { name: 'teller', version: '5.0.1' } },
    };
    const search: ToolSearch = {
        ...TOOL_SEARCH_DEFAULTS,
        root: sandbox.path,
        toolCache: { root: realpathSync(sandbox.path), sources: new Map(), texts: new WeakMap(), values: new Map() },
    };
    const missing = await readUncachedToolInspection(search, tool);
    expect(missing.state).toBe('missing');
    expect(existsSync(join(sandbox.path, 'fallback-ran'))).toBe(false);
    await fakeNpmPackage(sandbox.path, { name: 'teller', version: '5.0.1', toolArguments: ['--line', '5.0.1'] });
    const installedSearch: ToolSearch = {
        ...search,
        toolCache: { root: realpathSync(sandbox.path), sources: new Map(), texts: new WeakMap(), values: new Map() },
    };
    expect(await readUncachedToolInspection(installedSearch, tool)).toMatchObject({
        state: 'ok',
        found: '5.0.1',
    });
    expect(existsSync(join(sandbox.path, 'fallback-ran'))).toBe(false);
});

test('a Python tool uses the tool project environment, not the repository .venv', async () => {
    await using sandbox = await testdir();
    await writeProgramCommand(
        sandbox.path,
        join('.venv', executableLayout.environmentFolder, `teller${executableLayout.environmentSuffix}`),
        'fakes/tool',
        '--write',
        'fallback-ran=',
        '--line',
        '1.2.3',
    );
    const tool: Tool = {
        name: 'teller',
        kind: 'program',
        version: '1.2.3',
        installers: { pypi: { name: 'teller', version: '1.2.3' } },
    };
    const search: ToolSearch = {
        ...TOOL_SEARCH_DEFAULTS,
        root: sandbox.path,
        toolCache: { root: realpathSync(sandbox.path), sources: new Map(), texts: new WeakMap(), values: new Map() },
    };
    expect(await readUncachedToolInspection(search, tool)).toMatchObject({ state: 'missing' });
    await writeProgramCommand(
        sandbox.path,
        join(
            GSPOT_PATHS.pythonEnvironment,
            executableLayout.environmentFolder,
            `teller${executableLayout.environmentSuffix}`,
        ),
        'fakes/tool',
        '--line',
        '1.2.3',
    );
    const installedSearch: ToolSearch = {
        ...search,
        toolCache: { root: realpathSync(sandbox.path), sources: new Map(), texts: new WeakMap(), values: new Map() },
    };
    expect(await readUncachedToolInspection(installedSearch, tool)).toMatchObject({
        state: 'ok',
        found: '1.2.3',
    });
    expect(existsSync(join(sandbox.path, 'fallback-ran'))).toBe(false);
});
