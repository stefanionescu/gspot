import semver from 'semver';
import { MISSING_CODE } from '#cli/config/system.ts';
import { MISE_INSTALL_URL } from '#cli/config/tools/programs.ts';
import { NPM_TOOL_PROJECT, RELEASE_AGE_VERSIONS } from '#cli/config/tools/installers.ts';

// bun project
export const BUN_PACKAGE_JSON = '{"private":true,"packageManager":"bun@0.0.0-test"}';

// npm credentials
export const CREDENTIAL_TOKEN = 'synthetic-generated-lockfile-token';
export const CREDENTIAL_LOCKFILE = JSON.stringify({
    workspaces: { '': { devDependencies: { prettier: '3.8.1' } } },
    packages: { prettier: ['prettier@3.8.1', `https://registry.example.com/${CREDENTIAL_TOKEN}`, {}, 'integrity'] },
});
export const CREDENTIAL_PACKAGE_JSON = JSON.stringify({ ...NPM_TOOL_PROJECT, devDependencies: { prettier: '3.8.1' } });

// npm lockfiles
export const BUN_LOCKFILE_URLS = `{
  "workspaces": {},
  "packages": {
    "first": ["first@1.0.0", "https://registry.npmjs.org/first/-/first-1.0.0.tgz", {}, "sha512-YQ=="],
    "other": ["other@1.0.0", "https://other.example/other/-/other-1.0.0.tgz", {}, "sha512-YQ=="]
  }
}
`;
export const LOCKFILE_REGISTRY = { npm_config_registry: 'https://registry.npmjs.org/' };
export const LOCKFILE_REGISTRY_CASES = [
    [
        'public tarball outside the private default registry',
        'is-number',
        '7.0.0',
        'https://registry.npmjs.org/is-number/-/is-number-7.0.0.tgz',
        false,
        { npm_config_registry: 'https://packages.example/' },
        'is-number',
    ],
    [
        'exact private default registry tarball',
        'is-number',
        '7.0.0',
        'https://packages.example/is-number/-/is-number-7.0.0.tgz',
        true,
        { npm_config_registry: 'https://packages.example/' },
        'is-number',
    ],
    [
        'public tarball explicitly selected for a scope',
        '@example/package',
        '7.0.0',
        'https://registry.npmjs.org/@example/package/-/package-7.0.0.tgz',
        true,
        {
            npm_config_registry: 'https://packages.example/',
            'npm_config_@example:registry': 'https://registry.npmjs.org/',
        },
        '@example/package',
    ],
    [
        'public tarball outside a private scope registry',
        '@example/package',
        '7.0.0',
        'https://registry.npmjs.org/@example/package/-/package-7.0.0.tgz',
        false,
        {
            npm_config_registry: 'https://registry.npmjs.org/',
            'npm_config_@example:registry': 'https://packages.example/',
        },
        '@example/package',
    ],
] as const;
export const LOCKFILE_SECURITY_CASES = [
    ['portable package', 'is-number', '7.0.0', '', true],
    ['identity swap', 'left-pad', '1.3.0', '', false],
    ['root downgrade', 'is-number', '6.0.0', '', false],
    ['registry tarball swap', 'is-number', '7.0.0', 'https://registry.npmjs.org/left-pad/-/left-pad-1.3.0.tgz', false],
    ['standard tarball', 'is-number', '7.0.0', 'https://registry.npmjs.org/is-number/-/is-number-7.0.0.tgz', true],
] as const;
export const ROOT_DEPENDENCIES = [
    {
        name: 'npm with root development dependencies',
        manager: 'npm',
        source: '{"packages":{"":{"devDependencies":{"eslint":"9.39.5"},"dependencies":{"runtime":"1.0.0"}},"node_modules/eslint":{"version":"9.39.5","integrity":"sha512-YQ=="},"apps/api":{"devDependencies":{"typescript":"5.9.3"}}}}',
        expected: { eslint: '9.39.5' },
    },
    {
        name: 'npm without development dependencies',
        manager: 'npm',
        source: '{"packages":{"":{"dependencies":{"runtime":"1.0.0"}}}}',
        expected: {},
    },
    {
        name: 'bun with root development dependencies',
        manager: 'bun',
        source: '{"workspaces":{"":{"devDependencies":{"eslint":"9.39.5"},"dependencies":{"runtime":"1.0.0"}},"apps/api":{"devDependencies":{"typescript":"5.9.3"}}},"packages":{"eslint":["eslint@9.39.5","",{},"sha512-YQ=="]}}',
        expected: { eslint: '9.39.5' },
    },
    { name: 'bun without development dependencies', manager: 'bun', source: '{"workspaces":{}}', expected: {} },
    {
        name: 'pnpm with root development dependencies',
        manager: 'pnpm',
        source: `importers:
  .:
    devDependencies:
      eslint:
        specifier: 9.39.5
        version: 9.39.5
    dependencies:
      runtime:
        specifier: 1.0.0
  apps/api:
    devDependencies:
      typescript:
        specifier: 5.9.3
packages:
  eslint@9.39.5:
    resolution:
      integrity: sha512-YQ==
`,
        expected: { eslint: '9.39.5' },
    },
] as const;

// npm registry
export const LINKED_NODE_FILES = {
    'actual/bin/node': '',
    'actual/etc/npmrc': 'registry=https://actual.example/\n',
    'linked/bin/.keep': '',
    'linked/etc/npmrc': 'registry=https://wrong.example/\n',
    'project/package.json': '{"private":true}',
};
export const NPM_PREFIX_ENVIRONMENT = {
    PREFIX: undefined,
    npm_config_prefix: undefined,
    NPM_CONFIG_PREFIX: undefined,
    npm_config_globalconfig: undefined,
    NPM_CONFIG_GLOBALCONFIG: undefined,
    NPM_CONFIG_USERCONFIG: undefined,
    npm_config_registry: undefined,
    NPM_CONFIG_REGISTRY: undefined,
};
export const NPMRC_REFUSALS = [
    {
        name: 'a registry password with a broken percent escape',
        source: 'registry=https://u:pa%zz@host/\n',
    },
    {
        name: 'a scoped registry with an incomplete username escape',
        source: '@company:registry=https://bad%F:pass@example.test/\n',
    },
    {
        name: 'a scoped registry without an origin',
        source: '@company:registry=bad-url\n',
    },
    {
        name: 'a number setting with text',
        source: 'maxsockets=not-a-number\n',
    },
] as const;

// pnpm versions
const PNPM_MINIMUM = RELEASE_AGE_VERSIONS.pnpm;
const PNPM_MAJOR = String(semver.major(PNPM_MINIMUM));
const UNSUPPORTED_PNPM = `${PNPM_MAJOR}.0.0`;
export const PNPM_VERSION_CASES = [
    {
        name: 'runs with the tool Node.js version and accepts the minimum release age version',
        version: PNPM_MINIMUM,
        run: { stdout: `${PNPM_MINIMUM}\n` },
        expected: { status: 'fulfilled' },
    },
    {
        name: 'below the minimum version names the pin to change',
        version: UNSUPPORTED_PNPM,
        run: { stdout: `${UNSUPPORTED_PNPM}\n` },
        expected: {
            status: 'rejected',
            reason: {
                name: 'GspotError',
                code: 'install',
                message: `gspot needs pnpm ${PNPM_MINIMUM} or later, which holds back new releases for dependencies.min_release_age_days. Found ${UNSUPPORTED_PNPM}. Change the pnpm version that package.json pins.`,
            },
        },
    },
    {
        name: 'reports the required major and the version that mise ran',
        version: PNPM_MINIMUM,
        run: { stdout: '9.15.0\n' },
        expected: {
            status: 'rejected',
            reason: {
                name: 'GspotError',
                code: 'tool',
                message: `The tool project requires pnpm@${PNPM_MAJOR}.x, and found 9.15.0. Install that package manager version first.`,
            },
        },
    },
    {
        name: 'explains how to install mise when it is missing',
        version: PNPM_MINIMUM,
        run: { code: MISSING_CODE, end: 'missing' },
        expected: {
            status: 'rejected',
            reason: {
                name: 'GspotError',
                code: 'tool',
                message: `The tool project requires pnpm@${PNPM_MAJOR}.x, which gspot starts through mise, and mise is not on PATH. Install mise (${MISE_INSTALL_URL}) first.`,
            },
        },
    },
] as const;
