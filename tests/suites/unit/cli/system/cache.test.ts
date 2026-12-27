import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { GspotError } from '#cli/system/errors.ts';
import { remember, openRunCache } from '#cli/system/cache.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { createTemporaryFolder } from '#cli/system/files/temporary.ts';

test('a missing cache root reports the path as a filesystem error', () => {
    using folder = createTemporaryFolder();
    const missing = join(folder.path, 'gone');
    expect(() => openRunCache(missing)).toThrow(GspotError);
    expect(() => openRunCache(missing)).toThrow(missing);
});

test('a cached rejection stays with its key and run', async () => {
    const key = Symbol('read');
    const failure = new Error('The first read failed.');
    const cache = openRunCache(process.cwd());
    const read = remember(cache, key, 'file', () => Promise.reject(failure));
    expect(await captureRejection(read)).toBe(failure);
    expect(remember(cache, key, 'file', () => Promise.resolve('retry'))).toBe(read);
    expect(remember(cache, key, 'other', () => 'independent')).toBe('independent');
    const next = openRunCache(process.cwd());
    expect(remember(next, key, 'file', () => 'recovered')).toBe('recovered');
});
