import { join } from 'node:path';
import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import type { GspotError } from '#cli/system/errors.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { statSync, lstatSync, readFileSync } from 'node:fs';
import { findLocalPath, buildArgumentPath, readUnlessMissing } from '#cli/system/paths.ts';

test('a path argument outside the repository reports an arguments error', () => {
    expect(() => buildArgumentPath('/repo', '/repo/app', '../../outside')).toThrow(
        matchFields<GspotError>({
            name: 'GspotError',
            code: 'arguments',
            message: expect.stringContaining('../../outside') as string,
        }),
    );
});

test.each([
    { folder: '', path: 'main.ts', held: true },
    { folder: 'app', path: 'app', held: true },
    { folder: 'app', path: 'app/src/main.ts', held: true },
    { folder: 'app', path: 'apple/main.ts', held: false },
])('the folder $folder holds $path: $held', ({ folder, path, held }) => {
    expect(findLocalPath(folder, path) !== undefined).toBe(held);
});

test.each([
    ['a missing file', 'missing.txt'],
    ['a path under a file', 'source.txt/inner.txt'],
])('the read of %s gives undefined', async (_label, path) => {
    await using sandbox = await testdir({ 'source.txt': 'source' });
    const target = join(sandbox.path, path);
    expect(readUnlessMissing(() => statSync(target))).toBeUndefined();
    expect(readUnlessMissing(() => lstatSync(target))).toBeUndefined();
    expect(readUnlessMissing(() => readFileSync(target))).toBeUndefined();
});

test('the read of a folder as a file throws its own error', async () => {
    await using sandbox = await testdir({ 'folder/file.txt': 'text' });
    expect(() => readUnlessMissing(() => readFileSync(join(sandbox.path, 'folder')))).toThrow(
        matchFields<NodeJS.ErrnoException>({ code: 'EISDIR' }),
    );
});
