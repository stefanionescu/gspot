import { test, expect } from 'bun:test';
import type { GspotError } from '#cli/system/errors.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { findLocalPath, buildArgumentPath } from '#cli/system/paths.ts';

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
