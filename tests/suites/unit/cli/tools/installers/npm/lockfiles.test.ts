import { test, expect } from 'bun:test';
import { parseToolLockfile } from '#cli/parsers/projects/tool-lockfiles.ts';
import { LOCKFILE_REGISTRY, BUN_LOCKFILE_URLS } from '#tests/config/tools/npm.ts';

import {
    selectLockfileName,
    stripBunRegistryUrls,
    hasStandardNpmOrigins,
} from '#cli/tools/installers/npm/lockfiles.ts';

test('a Bun package alias that names another package is refused', () => {
    const dependencies = { 'is-number': '7.0.0' };
    const matchingLockfile = parseToolLockfile(
        selectLockfileName('bun'),
        JSON.stringify({
            workspaces: { '': { devDependencies: dependencies } },
            packages: {
                'is-number': ['is-number@7.0.0', '', {}, 'sha512-YQ=='],
                other: ['other@1.0.0', '', {}, 'sha512-YQ=='],
            },
        }),
        'bun',
    )!;
    expect(hasStandardNpmOrigins('bun', matchingLockfile, LOCKFILE_REGISTRY)).toBe(true);
    const aliasLockfile = parseToolLockfile(
        selectLockfileName('bun'),
        JSON.stringify({
            workspaces: { '': { devDependencies: dependencies } },
            packages: {
                'is-number': ['is-number@7.0.0', '', {}, 'sha512-YQ=='],
                other: ['other@npm:crafted@1.0.0', '', {}, 'sha512-YQ=='],
            },
        }),
        'bun',
    )!;
    expect(hasStandardNpmOrigins('bun', aliasLockfile, LOCKFILE_REGISTRY)).toBe(false);
});

test('Bun registry stripping preserves every byte outside the selected tarball address', () => {
    expect(stripBunRegistryUrls(BUN_LOCKFILE_URLS, LOCKFILE_REGISTRY)).toBe(
        BUN_LOCKFILE_URLS.replace('https://registry.npmjs.org/first/-/first-1.0.0.tgz', ''),
    );
});
