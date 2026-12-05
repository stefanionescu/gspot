import { test, expect } from 'bun:test';
import type { GspotError } from '#cli/system/errors.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { isWindows } from '#tests/setup/system/platform.ts';
import { readCacheFolder } from '#cli/system/environment.ts';
import { overrideEnvironment } from '#tests/setup/system/environment.ts';

// Other systems take the cache folder from the home folder, which Bun reads once when it starts.
test.skipIf(!isWindows)('a relative LOCALAPPDATA is refused', () => {
    using _environment = overrideEnvironment({ XDG_CACHE_HOME: undefined, LOCALAPPDATA: 'cache' });
    expect(() => readCacheFolder()).toThrow(matchFields<GspotError>({ name: 'GspotError', code: 'filesystem' }));
});

test.each(['', 'cache'])('an XDG_CACHE_HOME of %p counts as unset', (value) => {
    using _unset = overrideEnvironment({ XDG_CACHE_HOME: undefined });
    const folder = readCacheFolder();
    using _environment = overrideEnvironment({ XDG_CACHE_HOME: value });
    expect(readCacheFolder()).toBe(folder);
});
