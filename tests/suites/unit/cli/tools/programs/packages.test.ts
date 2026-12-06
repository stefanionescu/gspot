import { join } from 'node:path';
import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import type { Tool } from '#cli/types/manifests.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import type { GspotError } from '#cli/system/errors.ts';
import { listProgramPaths } from '#cli/system/processes/programs.ts';
import { MALFORMED_PACKAGES, UNREADABLE_PACKAGE } from '#tests/config/tools/programs.ts';
import { readToolCommandPrefix, findInstalledDependency } from '#cli/tools/programs/packages.ts';

test('an installed dependency version is found when exports hide its package manifest', async () => {
    await using sandbox = await testdir({
        'package.json': '{}',
        'node_modules/hidden/package.json': '{"name":"hidden","version":"1.2.3","exports":{".":"./index.js"}}',
        'node_modules/hidden/index.js': 'export {};',
    });
    expect(findInstalledDependency(sandbox.path, 'package.json', 'hidden')).toStrictEqual({
        path: join(sandbox.path, 'node_modules/hidden/package.json'),
        version: '1.2.3',
    });
    expect(findInstalledDependency(sandbox.path, 'package.json', 'missing')).toBeUndefined();
});

test('a malformed package.json of an installed dependency is named by its path from the repository root', async () => {
    await using sandbox = await testdir(MALFORMED_PACKAGES.files);
    expect(() => findInstalledDependency(sandbox.path, 'package.json', 'teller')).toThrow(
        expect.objectContaining({ name: 'GspotError', message: MALFORMED_PACKAGES.errors.installed }) as GspotError,
    );
});

test('a malformed package.json of a dependency installed outside the repository is named by its absolute path', async () => {
    await using sandbox = await testdir(MALFORMED_PACKAGES.files);
    const message = join(sandbox.path, MALFORMED_PACKAGES.errors.installed);
    expect(() => findInstalledDependency(join(sandbox.path, 'app'), 'package.json', 'teller')).toThrow(
        expect.objectContaining({ name: 'GspotError', message }) as GspotError,
    );
});

test('an installed package.json that is a folder is named by its path from the repository root', async () => {
    await using sandbox = await testdir(UNREADABLE_PACKAGE.files);
    expect(() => findInstalledDependency(sandbox.path, 'package.json', 'teller')).toThrow(
        expect.objectContaining({ name: 'GspotError', message: UNREADABLE_PACKAGE.error }) as GspotError,
    );
});

test.each([
    { bin: 'cli.js', script: 'cli.js' },
    { bin: { teller: 'bin/teller.js', other: 'bin/other.js' }, script: 'bin/teller.js' },
])('an npm tool of the tool project starts through Node at $script', async ({ bin, script }) => {
    await using sandbox = await testdir({
        [`${GSPOT_PATHS.nodeModules}/teller/package.json`]: JSON.stringify({ name: 'teller', version: '1.0.0', bin }),
    });
    const tool: Tool = {
        name: 'teller',
        kind: 'program',
        version: '1.0.0',
        installers: { npm: { name: 'teller', version: '1.0.0' } },
    };
    const path = join(sandbox.path, GSPOT_PATHS.nodeModules, '.bin', 'teller');
    expect(readToolCommandPrefix(sandbox.path, tool, path)).toStrictEqual([
        listProgramPaths('node')[0]!,
        join(sandbox.path, GSPOT_PATHS.nodeModules, 'teller', script),
    ]);
});
