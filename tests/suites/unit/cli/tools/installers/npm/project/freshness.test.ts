import { stringify } from 'yaml';
import { test, expect, describe } from 'bun:test';
import { GSPOT_FOLDER } from '#cli/config/system.ts';
import { openSession } from '#cli/engine/session.ts';
import { buildNpmToolInstall } from '#tests/setup/cli/tools.ts';
import { buildConfiguration } from '#tests/setup/cli/manifests.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { stringify as stringifyToml } from '@decimalturn/toml-patch';
import type { ToolPackageManagerName } from '#cli/types/repository.ts';
import { isNpmLockfileFresh } from '#cli/tools/installers/npm/project.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { selectLockfileName } from '#cli/tools/installers/npm/lockfiles.ts';

import {
    LOCKFILE_REGISTRY,
    ROOT_DEPENDENCIES,
    LOCKFILE_REGISTRY_CASES,
    LOCKFILE_SECURITY_CASES,
} from '#tests/config/tools/npm.ts';

/**
Tell whether the install of a sandbox takes a tool lockfile of the package manager as fresh, when the configurations
pin the given npm packages and the npm settings name the given registries.
*/
async function isToolLockfileFresh(
    packageManager: ToolPackageManagerName,
    lockfile: string,
    pins: Record<string, string>,
    registryEnvironment: Record<string, string> = LOCKFILE_REGISTRY,
): Promise<boolean> {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([]),
        'package.json': JSON.stringify({ private: true, packageManager: `${packageManager}@0.0.0-test` }),
        [`${GSPOT_FOLDER}/${selectLockfileName(packageManager)}`]: lockfile,
    });
    using session = await openSession(sandbox.path);
    const install = await buildNpmToolInstall(session);
    const tools = Object.entries(pins).map(([name, version]) => ({ name, npm: name, version }));
    const pinConfiguration = buildConfiguration('pins', {
        tables: tools.length === 0 ? '' : stringifyToml({ tool: tools }),
    });
    return isNpmLockfileFresh({
        ...install,
        registryEnvironment,
        session: { ...session, toolConfigurations: [pinConfiguration] },
    });
}

test.each([...ROOT_DEPENDENCIES])(
    'a $name lockfile is current only with the root development dependencies',
    async ({ manager, source, expected }) => {
        expect(await isToolLockfileFresh(manager, source, expected)).toBe(true);
        expect(await isToolLockfileFresh(manager, source, { ...expected, unrelated: '1.0.0' })).toBe(false);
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
    test.each(rows)('$scenario preserves the pinned package identity', async (row) => {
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
        expect(await isToolLockfileFresh(packageManager, content, dependencies, env)).toBe(expected);
    });
});

test('a pnpm lockfile with an extra root development dependency is stale', async () => {
    const source = stringify({
        importers: { '.': { devDependencies: { extra: { specifier: '1.0.0', version: '1.0.0' } } } },
        packages: {},
    });
    expect(await isToolLockfileFresh('pnpm', source, {})).toBe(false);
});

test('a tool pnpm lockfile in the two-document form is fresh when its pins match', async () => {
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
    expect(await isToolLockfileFresh('pnpm', source, { 'is-number': '7.0.0' })).toBe(true);
});
