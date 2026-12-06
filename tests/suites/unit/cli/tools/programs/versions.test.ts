import { join } from 'node:path';
import { testdir } from 'testdirs';
import { realpathSync } from 'node:fs';
import { test, expect } from 'bun:test';
import type { Tool } from '#cli/types/manifests.ts';
import { fakeNpmPackage } from '#tests/setup/cli/tools.ts';
import { isWindows } from '#tests/setup/system/platform.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { REPOSITORY_ROOT } from '#tests/setup/runner/run-folder.ts';
import { fakeExecutableLookup } from '#tests/setup/system/fakes.ts';
import { executableLayout } from '#cli/system/processes/programs.ts';
import type { ToolSearch, ToolInspection } from '#cli/types/tools.ts';
import { writeProgramCommand } from '#tests/setup/system/programs.ts';
import { readUncachedToolInspection } from '#cli/tools/programs/inspect.ts';

import {
    VERSION_OUTPUTS,
    TELLER_NPM_TOOL,
    MALFORMED_PACKAGES,
    TOOL_SEARCH_DEFAULTS,
} from '#tests/config/tools/programs.ts';

/**
Inspect a system program whose version command runs the fake tool with the given arguments. The inspection runs in an
empty folder, and the program lookup finds the Bun executable that runs the fake tool.
*/
async function inspectSystemProgram(
    fields: Pick<Tool, 'name' | 'min_version'>,
    toolArguments: readonly string[],
): Promise<ToolInspection> {
    await using sandbox = await testdir();
    using _which = fakeExecutableLookup(process.execPath);
    const tool: Tool = {
        ...fields,
        kind: 'program',
        system: true,
        installers: {},
        version_command: [join(REPOSITORY_ROOT, 'tests/setup/programs/fakes/tool.ts'), ...toolArguments],
    };
    const search: ToolSearch = {
        ...TOOL_SEARCH_DEFAULTS,
        root: sandbox.path,
        toolCache: { root: realpathSync(sandbox.path), sources: new Map(), texts: new WeakMap(), values: new Map() },
    };
    return await readUncachedToolInspection(search, tool);
}

test.each([
    ['1.2.3', 'outdated'],
    ['9.9.9', 'newer'],
])(
    'a pinned program on PATH that prints %s is %s, and in a mise folder it is the pin unless the version runs',
    async (version, state) => {
        await using sandbox = await testdir();
        await writeProgramCommand(sandbox.path, 'bin/teller', 'fakes/tool', '--line', version);
        using _which = fakeExecutableLookup(join(sandbox.path, 'bin', isWindows ? 'teller.cmd' : 'teller'));
        const tool: Tool = { name: 'teller', kind: 'program', version: '5.0.1', installers: {}, min_version: '5.0.0' };
        const cacheRoot = realpathSync(sandbox.path);
        const pathSearch: ToolSearch = {
            ...TOOL_SEARCH_DEFAULTS,
            root: sandbox.path,
            toolCache: { root: cacheRoot, sources: new Map(), texts: new WeakMap(), values: new Map() },
        };
        const onPath = await readUncachedToolInspection(pathSearch, tool);
        expect(onPath).toMatchObject({ state, found: version });
        const search: ToolSearch = {
            ...pathSearch,
            toolCache: { root: cacheRoot, sources: new Map(), texts: new WeakMap(), values: new Map() },
            miseBinPaths: [join(sandbox.path, 'bin')],
        };
        expect(await readUncachedToolInspection(search, tool)).toMatchObject({ state: 'ok', found: '5.0.1' });
        expect(await readUncachedToolInspection({ ...search, runsVersionCommand: true }, tool)).toMatchObject({
            state,
            found: version,
        });
    },
);

test('a run keeps the version of an npm package, and reports a package that cannot start', async () => {
    await using sandbox = await testdir();
    const search: ToolSearch = {
        ...TOOL_SEARCH_DEFAULTS,
        root: sandbox.path,
        toolCache: { root: realpathSync(sandbox.path), sources: new Map(), texts: new WeakMap(), values: new Map() },
        runsVersionCommand: true,
    };
    await fakeNpmPackage(sandbox.path, { name: 'teller', version: '5.0.1', toolArguments: ['--line', '4.4.2'] });
    expect(
        await readUncachedToolInspection(search, {
            name: 'teller',
            kind: 'program',
            version: '5.0.1',
            installers: { npm: { name: 'teller', version: '5.0.1' } },
        }),
    ).toMatchObject({
        state: 'ok',
        found: '5.0.1',
    });
    await fakeNpmPackage(sandbox.path, { name: 'broken', version: '5.0.1', toolArguments: ['--exit', '3'] });
    expect(
        await readUncachedToolInspection(search, {
            name: 'broken',
            kind: 'program',
            version: '5.0.1',
            installers: { npm: { name: 'broken', version: '5.0.1' } },
        }),
    ).toMatchObject({
        state: 'error',
        note: 'The version command of broken failed (exit 3).',
    });
});

test.each([...VERSION_OUTPUTS])(
    'version output with $name gives the state $state',
    async ({ toolArguments, state, found, note }) => {
        const inspection = await inspectSystemProgram({ name: 'version-teller' }, toolArguments);
        expect({ state: inspection.state, found: inspection.found, note: inspection.note }).toStrictEqual({
            state,
            found,
            note: note === undefined ? undefined : (expect.stringContaining(note) as string),
        });
    },
);

test('a system program below its minimum version is outdated, and one above it is a system tool', async () => {
    const states: string[] = [];
    for (const version of ['3.2.57', '5.2.0']) {
        const inspection = await inspectSystemProgram({ name: 'teller', min_version: '4.4' }, ['--line', version]);
        expect(inspection).toMatchObject({ found: version, minimumVersion: '4.4' });
        states.push(inspection.state);
    }
    expect(states).toStrictEqual(['outdated', 'system']);
});

test('a Python tool is the version of its dist-info folder, whatever it prints', async () => {
    await using sandbox = await testdir({
        '.gspot/.venv/lib/python3.13/site-packages/some_tool-1.2.3.dist-info/METADATA': '',
    });
    await writeProgramCommand(
        sandbox.path,
        `.gspot/.venv/${executableLayout.environmentFolder}/some-tool`,
        'fakes/tool',
        '--line',
        '9.9.9',
    );
    const tool: Tool = {
        name: 'some-tool',
        kind: 'program',
        version: '1.2.4',
        installers: { pypi: { name: 'some-tool', version: '1.2.4' } },
    };
    const search: ToolSearch = {
        ...TOOL_SEARCH_DEFAULTS,
        root: sandbox.path,
        toolCache: { root: realpathSync(sandbox.path), sources: new Map(), texts: new WeakMap(), values: new Map() },
    };
    expect(await readUncachedToolInspection(search, tool)).toMatchObject({ found: '1.2.3', state: 'outdated' });
});

test('a malformed package.json of a project program is named by its path from the repository root', async () => {
    await using sandbox = await testdir(MALFORMED_PACKAGES.files);
    const root = realpathSync(sandbox.path);
    await writeProgramCommand(root, 'node_modules/.bin/teller', 'fakes/tool');
    const search: ToolSearch = {
        ...TOOL_SEARCH_DEFAULTS,
        root,
        toolCache: { root, sources: new Map(), texts: new WeakMap(), values: new Map() },
    };
    const error = await captureRejection(readUncachedToolInspection(search, TELLER_NPM_TOOL));
    expect(error.message).toBe(MALFORMED_PACKAGES.errors.installed);
});
