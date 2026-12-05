import { stringify } from 'yaml';
import { test, expect, describe } from 'bun:test';
import { parseToolLockfile } from '#cli/parsers/projects/tool-lockfiles.ts';

import {
    LOCKFILE_REGISTRY,
    ROOT_DEPENDENCIES,
    LOCKFILE_REGISTRY_CASES,
    LOCKFILE_SECURITY_CASES,
} from '#tests/config/tools/npm.ts';
import {
    hasLockedNpmPins,
    selectLockfileName,
    stripBunRegistryUrls,
    hasStandardNpmOrigins,
} from '#cli/tools/installers/npm/lockfiles.ts';

test.each([...ROOT_DEPENDENCIES])(
    'a $name lockfile is current only with the root development dependencies',
    ({ manager, source, expected }) => {
        const document = parseToolLockfile(selectLockfileName(manager), source, manager)!;
        expect(hasLockedNpmPins(manager, document, expected)).toBe(true);
        expect(hasLockedNpmPins(manager, document, { ...expected, unrelated: '1.0.0' })).toBe(false);
    },
);

describe.each(['bun', 'npm', 'pnpm'] as const)('%s tool lockfile', (packageManager) => {
    const rows = [
        ...LOCKFILE_SECURITY_CASES.map((row) => [...row, LOCKFILE_REGISTRY, 'is-number'] as const),
        ...(packageManager === 'bun' ? LOCKFILE_REGISTRY_CASES : []),
    ].map(([scenario, name, version, address, expected, env, dependency]) => ({
        scenario,
        name,
        version,
        address,
        expected,
        env,
        dependency,
    }));
    test.each(rows)('$scenario preserves the pinned package identity', (row) => {
        const { name, version, address, expected, env, dependency } = row;
        const dependencies = { [dependency]: '7.0.0' };
        const integrity = 'sha512-YQ==';
        let content: string;
        if (packageManager === 'bun')
            content = JSON.stringify({
                workspaces: { '': { devDependencies: dependencies } },
                packages: { [dependency]: [`${name}@${version}`, address, {}, integrity] },
            });
        else if (packageManager === 'npm')
            content = JSON.stringify({
                packages: {
                    '': { devDependencies: dependencies },
                    [`node_modules/${dependency}`]: { name, version, resolved: address, integrity },
                },
            });
        else
            content = stringify({
                importers: { '.': { devDependencies: { [dependency]: { specifier: '7.0.0', version } } } },
                packages: {
                    [`${dependency}@${version}`]: {
                        name,
                        resolution: { integrity, ...(address !== '' && { tarball: address }) },
                    },
                },
            });
        const document = parseToolLockfile(selectLockfileName(packageManager), content, packageManager)!;
        const isFresh =
            hasLockedNpmPins(packageManager, document, dependencies) &&
            hasStandardNpmOrigins(packageManager, document, env);
        expect(isFresh).toBe(expected);
    });
});

test('a Bun package alias that names another package is refused', () => {
    const dependencies = { 'is-number': '7.0.0' };
    const buildLockfile = (identity: string): Record<string, unknown> =>
        parseToolLockfile(
            selectLockfileName('bun'),
            JSON.stringify({
                workspaces: { '': { devDependencies: dependencies } },
                packages: {
                    'is-number': ['is-number@7.0.0', '', {}, 'sha512-YQ=='],
                    other: [identity, '', {}, 'sha512-YQ=='],
                },
            }),
            'bun',
        )!;
    expect(hasStandardNpmOrigins('bun', buildLockfile('other@1.0.0'), LOCKFILE_REGISTRY)).toBe(true);
    expect(hasStandardNpmOrigins('bun', buildLockfile('other@npm:crafted@1.0.0'), LOCKFILE_REGISTRY)).toBe(false);
});

test('Bun registry stripping preserves every byte outside the selected tarball address', () => {
    const source =
        '{\n  "workspaces": {},\n  "packages": {\n    "first": ["first@1.0.0", "https://registry.npmjs.org/first/-/first-1.0.0.tgz", {}, "sha512-YQ=="],\n    "other": ["other@1.0.0", "https://other.example/other/-/other-1.0.0.tgz", {}, "sha512-YQ=="]\n  }\n}\n';
    expect(stripBunRegistryUrls(source, LOCKFILE_REGISTRY)).toBe(
        source.replace('https://registry.npmjs.org/first/-/first-1.0.0.tgz', ''),
    );
});

test('a pnpm lockfile with an extra root development dependency is stale', () => {
    const source = stringify({
        importers: { '.': { devDependencies: { extra: { specifier: '1.0.0', version: '1.0.0' } } } },
        packages: {},
    });
    const document = parseToolLockfile(selectLockfileName('pnpm'), source, 'pnpm')!;
    expect(hasLockedNpmPins('pnpm', document, {})).toBe(false);
});

test('a tool pnpm lockfile in the two-document form is fresh when its pins match', () => {
    const packageManagerLock = stringify({
        lockfileVersion: '9.0',
        importers: {
            '.': {
                configDependencies: {},
                packageManagerDependencies: { pnpm: { specifier: '12.0.0', version: '12.0.0' } },
            },
        },
        packages: { 'pnpm@12.0.0': { resolution: { integrity: 'sha512-YQ==' } } },
    });
    const projectLock = stringify({
        lockfileVersion: '9.0',
        importers: { '.': { devDependencies: { 'is-number': { specifier: '7.0.0', version: '7.0.0' } } } },
        packages: { 'is-number@7.0.0': { resolution: { integrity: 'sha512-YQ==' } } },
    });
    const source = `---\n${packageManagerLock}\n---\n${projectLock}`;
    const document = parseToolLockfile(selectLockfileName('pnpm'), source, 'pnpm')!;
    expect(hasLockedNpmPins('pnpm', document, { 'is-number': '7.0.0' })).toBe(true);
});
