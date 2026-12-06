import { join } from 'node:path';
import { testdir } from 'testdirs';
import { realpathSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { readScopeAliases, readPackageAliases } from '#cli/configurations/language/javascript/aliases.ts';
import { ALIAS_PROJECT, SCOPE_ALIASES } from '#tests/config/configurations/language/javascript/checks.ts';

test('root and child aliases read their own files, and tsconfig paths win', async () => {
    await using sandbox = await testdir(ALIAS_PROJECT);
    const root = realpathSync(sandbox.path);
    expect(
        readScopeAliases(sandbox.path, '', { root, sources: new Map(), texts: new WeakMap(), values: new Map() }),
    ).toStrictEqual(SCOPE_ALIASES);
    expect(
        readScopeAliases(sandbox.path, 'web', { root, sources: new Map(), texts: new WeakMap(), values: new Map() }),
    ).toStrictEqual({
        '#app/*': 'web/src/*',
        '@web/*': 'web/typed/*',
        '#shared/*': 'web/compiler/*',
    });
});

test('inherited aliases are read relative to the file that declares them', async () => {
    await using sandbox = await testdir({
        'tsconfig.json': '{"extends":"./configs/tsconfig.json"}',
        'configs/tsconfig.json': '{"compilerOptions":{"paths":{"@app/*":["../src/*"]}}}',
    });
    const root = realpathSync(sandbox.path);
    expect(
        readScopeAliases(sandbox.path, '', { root, sources: new Map(), texts: new WeakMap(), values: new Map() }),
    ).toStrictEqual({
        '@app/*': 'src/*',
    });
    await writeFile(
        join(sandbox.path, 'configs/tsconfig.json'),
        '{"compilerOptions":{"baseUrl":"../app","paths":{"@app/*":["src/*"]}}}',
    );
    expect(
        readScopeAliases(sandbox.path, '', { root, sources: new Map(), texts: new WeakMap(), values: new Map() }),
    ).toStrictEqual({
        '@app/*': 'app/src/*',
    });
});

test('package aliases skip browser conditions and package targets, and resolve nested ESM conditions in order', async () => {
    await using sandbox = await testdir({
        'package.json':
            '{"imports":{"#runtime":{"browser":"./browser.js","node":{"import":"./node.js"},"default":"./fallback.js"},"#ordered":{"default":"./first.js","node":"./later.js"},"#external":"lodash"}}',
    });
    expect(readPackageAliases(sandbox.path, '')).toStrictEqual({ '#runtime': 'node.js', '#ordered': 'first.js' });
});
