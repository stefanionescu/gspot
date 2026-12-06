import { join } from 'node:path';
import { realpathSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { testdir, createFileTree } from 'testdirs';
import type { RunCache } from '#cli/types/system.ts';
import type { GspotError } from '#cli/system/errors.ts';
import { VALID_UTF8_TEXT } from '#tests/config/system.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { rm, mkdir, symlink, writeFile } from 'node:fs/promises';
import { readBytes, readContents, readTrackedText } from '#cli/system/files/reads.ts';

test('a tracked link whose target is missing reads as empty text, not as a missing file', async () => {
    await using sandbox = await testdir();
    await symlink('absent.md', join(sandbox.path, 'dangling.md'));
    expect(readTrackedText(sandbox.path, 'dangling.md')).toBe('');
    expect(
        readTrackedText(
            { root: realpathSync(sandbox.path), sources: new Map(), texts: new WeakMap(), values: new Map() },
            'dangling.md',
        ),
    ).toBe('');
});

test('reads tell a missing optional file, required bytes, and invalid UTF-8 apart', async () => {
    await using sandbox = await testdir();
    const missing = matchFields<GspotError>({ name: 'GspotError', code: 'filesystem' });
    expect(() => readTrackedText(sandbox.path, 'source.txt')).toThrow(missing);
    expect(() =>
        readTrackedText(
            { root: realpathSync(sandbox.path), sources: new Map(), texts: new WeakMap(), values: new Map() },
            'source.txt',
        ),
    ).toThrow(missing);
    expect(() => readBytes(sandbox.path, 'source.txt')).toThrow(matchFields<NodeJS.ErrnoException>({ code: 'ENOENT' }));
    const target = join(sandbox.path, 'source.txt');
    const invalid = Buffer.from([0xc3, 0x28]);
    await writeFile(target, invalid);
    expect(readBytes(sandbox.path, 'source.txt')).toStrictEqual(invalid);
    const failure = matchFields<GspotError>({ name: 'GspotError', code: 'filesystem' });
    expect(() => readTrackedText(sandbox.path, 'source.txt')).toThrow(failure);
    expect(() =>
        readTrackedText(
            { root: realpathSync(sandbox.path), sources: new Map(), texts: new WeakMap(), values: new Map() },
            'source.txt',
        ),
    ).toThrow(failure);
    await writeFile(target, VALID_UTF8_TEXT);
    expect(readTrackedText(sandbox.path, 'source.txt')).toBe(VALID_UTF8_TEXT);
    expect(
        readBytes(
            { root: realpathSync(sandbox.path), sources: new Map(), texts: new WeakMap(), values: new Map() },
            'source.txt',
            { limit: 5 },
        ),
    ).toStrictEqual(Buffer.from('valid'));
    await rm(target);
    await mkdir(target);
    const unreadable = matchFields<GspotError>({
        name: 'GspotError',
        code: 'filesystem',
        cause: matchFields<NodeJS.ErrnoException>({ code: 'EISDIR' }),
    });
    expect(() => readTrackedText(sandbox.path, 'source.txt')).toThrow(unreadable);
    expect(() =>
        readTrackedText(
            { root: realpathSync(sandbox.path), sources: new Map(), texts: new WeakMap(), values: new Map() },
            'source.txt',
        ),
    ).toThrow(unreadable);
    expect(() => readBytes(sandbox.path, 'source.txt')).toThrow(matchFields<NodeJS.ErrnoException>({ code: 'EISDIR' }));
});

test('reads refuse a link chain that leaves the folder and work after the link is fixed', async () => {
    await using sandbox = await testdir({
        'project/inside.txt': 'inside',
        'outside/source.txt': 'outside',
    });

    const root = join(sandbox.path, 'project');
    await symlink('../outside/source.txt', join(root, 'linked.txt'));
    const refusal = matchFields<GspotError>({ name: 'GspotError', code: 'filesystem' });
    expect(() => readTrackedText(root, 'linked.txt')).toThrow(refusal);
    expect(() =>
        readBytes(
            { root: realpathSync(root), sources: new Map(), texts: new WeakMap(), values: new Map() },
            'linked.txt',
            { limit: 4 },
        ),
    ).toThrow(refusal);
    await rm(join(root, 'linked.txt'));
    await symlink('inside.txt', join(root, 'linked.txt'));
    expect(readTrackedText(root, 'linked.txt')).toBe('inside');
});

test('the run cache keeps one copy per run and uncached reads see later edits', async () => {
    await using first = await testdir();
    await createFileTree(first.path, { 'source.txt': 'first' });
    const cache: RunCache = {
        root: realpathSync(first.path),
        sources: new Map(),
        texts: new WeakMap(),
        values: new Map(),
    };
    expect(readTrackedText(cache, 'source.txt')).toBe('first');
    await writeFile(join(first.path, 'source.txt'), 'edited');
    expect(readTrackedText(cache, 'source.txt')).toBe('first');
    expect(readTrackedText(cache.root, 'source.txt')).toBe('edited');
});

test('the run cache does not keep a failed read', async () => {
    await using sandbox = await testdir();
    await createFileTree(sandbox.path, { 'source.txt': 'original' });
    const cache: RunCache = {
        root: realpathSync(sandbox.path),
        sources: new Map(),
        texts: new WeakMap(),
        values: new Map(),
    };
    expect(readBytes(cache, 'source.txt').toString()).toBe('original');
    expect(() => readBytes(cache, 'missing.txt')).toThrow(matchFields<NodeJS.ErrnoException>({ code: 'ENOENT' }));
    await writeFile(join(sandbox.path, 'missing.txt'), 'recovered');
    expect(readBytes(cache, 'missing.txt').toString()).toBe('recovered');
});

test('a path under a file reads as missing', async () => {
    await using sandbox = await testdir({ 'source.txt': 'source' });
    const path = 'source.txt/inner.txt';
    expect(readContents(sandbox.path, [path])).toStrictEqual(new Map([[path, undefined]]));
    expect(() => readTrackedText(sandbox.path, path)).toThrow(`${path} is tracked but missing`);
});
