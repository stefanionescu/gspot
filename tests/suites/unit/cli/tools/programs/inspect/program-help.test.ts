import { join } from 'node:path';
import { testdir } from 'testdirs';
import { realpathSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { getTool } from '#cli/manifests/tools.ts';
import type { Tool } from '#cli/types/manifests.ts';
import type { RunCache } from '#cli/types/system.ts';
import type { ToolSearch } from '#cli/types/tools.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { isWindows } from '#tests/setup/system/platform.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { writeProgramCommand } from '#tests/setup/system/programs.ts';
import { overrideEnvironment } from '#tests/setup/system/environment.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { readRepository, listRepositoryFiles } from '#cli/repository/read.ts';
import { fakeCommands, fakeExecutableLookup } from '#tests/setup/system/fakes.ts';
import { formatUnavailableNote, readUncachedToolInspection } from '#cli/tools/programs/inspect.ts';

import {
    OUTDATED_TOOL,
    TELLER_NPM_TOOL,
    PROJECT_TOOL_HELP,
    MALFORMED_PACKAGES,
    OUTDATED_TOOL_CASES,
    NESTED_LOCKFILE_HELP,
    TOOL_SEARCH_DEFAULTS,
} from '#tests/config/tools/programs.ts';

test('a pinned program whose only executable is a mise shim that mise cannot resolve gives the mise error', async () => {
    await using sandbox = await testdir({ 'work/.keep': '' });
    const root = sandbox.path;
    const failure = ['--stderr', 'mise ERROR Config files are not trusted.', '--exit', '1'];
    await writeProgramCommand(root, 'mise/shims/vale', 'fakes/tool', ...failure);
    using _mise = fakeCommands('mise', () =>
        Promise.resolve({
            code: 1,
            stdout: '',
            stderr: 'mise ERROR Config files are not trusted.',
            end: 'exited',
            duration: 1,
        }),
    );
    using _environment = overrideEnvironment({ MISE_DATA_DIR: join(root, 'mise') });
    using _which = fakeExecutableLookup((name) =>
        join(root, name === 'mise' ? 'bin' : 'mise/shims', `${name}${isWindows ? '.cmd' : ''}`),
    );
    const work = join(root, 'work');
    const search: ToolSearch = {
        ...TOOL_SEARCH_DEFAULTS,
        root: work,
        toolCache: { root: realpathSync(work), sources: new Map(), texts: new WeakMap(), values: new Map() },
    };
    const inspection = await readUncachedToolInspection(search, {
        name: 'vale',
        kind: 'program',
        version: '0.0.0-test',
        installers: {},
    });
    expect(inspection).toStrictEqual({
        name: 'vale',
        state: 'missing',
        want: '0.0.0-test',
        help: expect.any(String) as string,
        note: expect.stringContaining('mise ERROR Config files are not trusted.') as string,
    });
});

test('a missing managed program names mise being absent from PATH instead of claiming the tool is uninstalled', async () => {
    await using sandbox = await testdir();
    using _lookup = fakeExecutableLookup(null);
    const tool: Tool = {
        name: 'scanner',
        kind: 'program',
        version: '0.0.0-test',
        installers: { mise: { name: 'scanner', version: '0.0.0-test', checksums: {} } },
    };
    const search: ToolSearch = {
        ...TOOL_SEARCH_DEFAULTS,
        root: sandbox.path,
        toolCache: { root: realpathSync(sandbox.path), sources: new Map(), texts: new WeakMap(), values: new Map() },
    };
    const inspection = await readUncachedToolInspection(search, tool);
    expect(inspection.state).toBe('missing');
    const note = formatUnavailableNote(tool, inspection, search.toolCache);
    expect(note).toStartWith('mise is not on PATH.');
    expect(note).not.toContain('is not installed');
});

test('a project tool names the install command of its package manager, or the missing install', async () => {
    const tool = getTool(readConfigurations().values(), 'vitest');
    using _which = fakeExecutableLookup(null);
    await using sandbox = await testdir(PROJECT_TOOL_HELP.files);
    const cacheRoot = realpathSync(sandbox.path);
    const helps = await Promise.all(
        Object.keys(PROJECT_TOOL_HELP.helps).map(async (folder) => {
            const search: ToolSearch = {
                ...TOOL_SEARCH_DEFAULTS,
                root: sandbox.path,
                toolCache: { root: cacheRoot, sources: new Map(), texts: new WeakMap(), values: new Map() },
                cwd: join(sandbox.path, folder),
            };
            const { help } = await readUncachedToolInspection(search, tool);
            return [folder, help];
        }),
    );
    expect(Object.fromEntries(helps)).toStrictEqual(PROJECT_TOOL_HELP.helps);
});

test('a project tool names the package manager of the tracked lockfile in a nested project', async () => {
    const tool = getTool(readConfigurations().values(), 'vitest');
    using _which = fakeExecutableLookup(null);
    await using sandbox = await createGitSandbox(NESTED_LOCKFILE_HELP.files, { commit: true });
    const toolCache: RunCache = {
        root: realpathSync(sandbox.path),
        sources: new Map(),
        texts: new WeakMap(),
        values: new Map(),
    };
    const repository = await readRepository(toolCache, await listRepositoryFiles(toolCache), {
        generatedPaths: [],
        scopes: [],
    });
    const search: ToolSearch = {
        ...TOOL_SEARCH_DEFAULTS,
        root: sandbox.path,
        repository,
        toolCache,
        cwd: join(sandbox.path, NESTED_LOCKFILE_HELP.folder),
    };
    const { help } = await readUncachedToolInspection(search, tool);
    expect(help).toBe(NESTED_LOCKFILE_HELP.help);
});

test.each([...OUTDATED_TOOL_CASES])(
    'an outdated system tool with $source names how to get a newer version, in package.json when the project lists it',
    async ({ fields, files, help }) => {
        await using sandbox = await testdir(files);
        await writeProgramCommand(sandbox.path, 'node_modules/.bin/teller', 'fakes/tool', '--line', '1.0.0');
        using _which = fakeExecutableLookup(null);
        const tool: Tool = { ...OUTDATED_TOOL, ...fields };
        const cacheRoot = realpathSync(sandbox.path);
        const rootSearch: ToolSearch = {
            ...TOOL_SEARCH_DEFAULTS,
            root: sandbox.path,
            toolCache: { root: cacheRoot, sources: new Map(), texts: new WeakMap(), values: new Map() },
        };
        const root = await readUncachedToolInspection(rootSearch, tool);
        expect(root).toMatchObject({ state: 'outdated', help: help.root });
        const projectSearch: ToolSearch = {
            ...rootSearch,
            toolCache: { root: cacheRoot, sources: new Map(), texts: new WeakMap(), values: new Map() },
            cwd: join(sandbox.path, 'app'),
        };
        const inProject = await readUncachedToolInspection(projectSearch, tool);
        expect(inProject).toMatchObject({ state: 'outdated', help: help.project });
    },
);

test('a malformed package.json of the project fails the tool lookup with a parse error that names it by its path from the repository root', async () => {
    await using sandbox = await testdir(MALFORMED_PACKAGES.files);
    using _which = fakeExecutableLookup(null);
    const search: ToolSearch = {
        ...TOOL_SEARCH_DEFAULTS,
        root: sandbox.path,
        toolCache: { root: realpathSync(sandbox.path), sources: new Map(), texts: new WeakMap(), values: new Map() },
        cwd: join(sandbox.path, 'app'),
    };
    const error = await captureRejection(readUncachedToolInspection(search, TELLER_NPM_TOOL));
    expect(error.message).toBe(MALFORMED_PACKAGES.errors.project);
});

test('a mise-pinned program keeps the refusal of the mise lookup when PATH holds only an older one', async () => {
    await using sandbox = await testdir();
    await writeProgramCommand(sandbox.path, 'active/vale', 'fakes/tool', '--line', '0.0.1');
    using _which = fakeExecutableLookup(join(sandbox.path, 'active', isWindows ? 'vale.cmd' : 'vale'));
    const tool: Tool = {
        name: 'vale',
        kind: 'program',
        version: '3.0.0',
        installers: { mise: { name: 'vale', version: '3.0.0', checksums: {} } },
    };
    const refusal = 'gspot may not read the mise tool project.';
    const search: ToolSearch = {
        ...TOOL_SEARCH_DEFAULTS,
        root: sandbox.path,
        toolCache: { root: realpathSync(sandbox.path), sources: new Map(), texts: new WeakMap(), values: new Map() },
        miseFailure: refusal,
    };
    const inspection = await readUncachedToolInspection(search, tool);
    expect(inspection.state).toBe('missing');
    expect(formatUnavailableNote(tool, inspection, search.toolCache)).toBe(refusal);
});
