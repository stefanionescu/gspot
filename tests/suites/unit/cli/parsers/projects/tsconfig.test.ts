import { testdir } from 'testdirs';
import { sep, join } from 'node:path';
import { realpathSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import type { RunCache } from '#cli/types/system.ts';
import { symlink, writeFile } from 'node:fs/promises';
import type { GspotError } from '#cli/system/errors.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { readTsconfig, readTsconfigProject } from '#cli/parsers/projects/tsconfig.ts';

test('a tsconfig can extend a dependency installed above the repository', async () => {
    await using sandbox = await testdir({
        'node_modules/compiler-settings/tsconfig.json': '{"compilerOptions":{"strict":true}}',
        'app/tsconfig.json': '{"extends":"compiler-settings/tsconfig.json"}',
    });
    const root = join(sandbox.path, 'app');
    expect(
        readTsconfig(root, join(root, 'tsconfig.json'), {
            root: realpathSync(root),
            sources: new Map(),
            texts: new WeakMap(),
            values: new Map(),
        })?.options.strict,
    ).toBe(true);
});

test('a tsconfig may name a target, a module, and a lib that the bundled compiler does not know yet', async () => {
    await using sandbox = await testdir({
        'tsconfig.json':
            '{"compilerOptions":{"strict":true,"target":"ES2099","module":"ES2099","lib":["ES2099.Promise"]}}',
    });
    const read = readTsconfig(sandbox.path, join(sandbox.path, 'tsconfig.json'), {
        root: realpathSync(sandbox.path),
        sources: new Map(),
        texts: new WeakMap(),
        values: new Map(),
    });
    expect(read?.options.strict).toBe(true);
});

test('a tsconfig keeps dependencies reached through a node_modules symlink readable', async () => {
    await using dependencies = await testdir({
        'node_modules/compiler-settings/package.json': '{"name":"compiler-settings","version":"1.0.0"}',
        'node_modules/compiler-settings/tsconfig.json': '{"compilerOptions":{"strict":true}}',
    });
    await using sandbox = await testdir({ 'tsconfig.json': '{"extends":"compiler-settings/tsconfig.json"}' });
    await symlink(join(dependencies.path, 'node_modules'), join(sandbox.path, 'node_modules'), 'dir');
    const cache: RunCache = {
        root: realpathSync(sandbox.path),
        sources: new Map(),
        texts: new WeakMap(),
        values: new Map(),
    };
    expect(readTsconfig(sandbox.path, join(sandbox.path, 'tsconfig.json'), cache)?.options.strict).toBe(true);
});

test('a TypeScript project comes from the nearest covering tsconfig.json and refuses an excluded file', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['typescript'], {
            level: 'all',
            scopes: [{ path: 'app' }, { path: 'app/deep' }, { path: 'sibling' }],
        }),
        'tsconfig.json': '{"compilerOptions":{"strict":true},"include":["app/**/*.ts"],"exclude":["app/excluded.ts"]}',
        'app/source.ts': 'export const amount = 1;\n',
        'app/deep/source.ts': 'export const amount = 2;\n',
        'app/excluded.ts': 'export const amount = 3;\n',
        'sibling/source.ts': 'export const amount = 4;\n',
    });
    const session = await openSession(sandbox.path);
    const covering = readTsconfigProject(session.root, 'app/deep', ['app/deep/source.ts'], session.cache);
    expect(covering?.path).toBe(join(session.root, 'tsconfig.json'));
    expect(
        readTsconfigProject(session.root, 'app', ['app/source.ts', 'app/excluded.ts'], session.cache),
    ).toBeUndefined();
    expect(readTsconfigProject(session.root, 'sibling', ['sibling/source.ts'], session.cache)).toBeUndefined();
    await writeFile(join(sandbox.path, 'app/tsconfig.json'), '{"files":["source.ts"]}');
    const nearest = await openSession(sandbox.path);
    expect(readTsconfigProject(nearest.root, 'app', ['app/source.ts'], nearest.cache)?.path).toBe(
        join(nearest.root, 'app/tsconfig.json'),
    );
    expect(readTsconfigProject(nearest.root, 'app/deep', ['app/deep/source.ts'], nearest.cache)).toBeUndefined();
});

test('tsconfig reads share one run cache per run and keep folders apart', async () => {
    await using first = await testdir({
        'tsconfig.json': '{"extends":"./base.json"}',
        'base.json': '{"compilerOptions":{"strict":true}}',
    });
    await using second = await testdir({ 'tsconfig.json': '{"compilerOptions":{"strict":false}}' });
    const cache: RunCache = {
        root: realpathSync(first.path),
        sources: new Map(),
        texts: new WeakMap(),
        values: new Map(),
    };
    const path = join(cache.root, 'tsconfig.json');
    const initial = readTsconfig(cache.root, path, cache)!;
    expect(initial.options.strict).toBe(true);
    const secondReads: RunCache = {
        root: realpathSync(second.path),
        sources: new Map(),
        texts: new WeakMap(),
        values: new Map(),
    };
    expect(() => readTsconfig(second.path, path, secondReads)).toThrow(
        matchFields<GspotError>({
            name: 'GspotError',
            code: 'configuration',
            cause: matchFields<GspotError>({ name: 'GspotError', code: 'filesystem' }),
        }),
    );
    await writeFile(join(first.path, 'base.json'), '{"compilerOptions":{"strict":false}}');
    expect(readTsconfig(cache.root, path, cache)).toStrictEqual(initial);
    const next: RunCache = {
        root: realpathSync(first.path),
        sources: new Map(),
        texts: new WeakMap(),
        values: new Map(),
    };
    expect(readTsconfig(next.root, path, next)?.options.strict).toBe(false);
    await writeFile(join(first.path, 'base.json'), '{');
    const invalid: RunCache = {
        root: realpathSync(first.path),
        sources: new Map(),
        texts: new WeakMap(),
        values: new Map(),
    };
    expect(() => readTsconfig(invalid.root, path, invalid)).toThrow(
        matchFields<GspotError>({
            name: 'GspotError',
            code: 'configuration',
            message: expect.stringContaining('tsconfig.json') as string,
        }),
    );
});

test('a tsconfig that extends a missing file names that file', async () => {
    await using sandbox = await testdir({ 'tsconfig.json': '{"extends":"./missing-base.json"}' });
    const cache: RunCache = {
        root: realpathSync(sandbox.path),
        sources: new Map(),
        texts: new WeakMap(),
        values: new Map(),
    };
    const nativeMissing = join(sandbox.path, 'missing-base.json');
    const missing = sep === '/' ? nativeMissing : nativeMissing.split(sep).join('/');
    expect(() => readTsconfig(cache.root, join(cache.root, 'tsconfig.json'), cache)).toThrow(
        matchFields<GspotError>({
            name: 'GspotError',
            code: 'configuration',
            message: expect.stringContaining(missing) as string,
        }),
    );
});
