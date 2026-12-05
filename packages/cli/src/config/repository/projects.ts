import { NODE_MODULES } from '#cli/config/system.ts';
import type { LOCKFILES } from '#cli/config/parsers/projects.ts';
import { ANY_FOLDER_PREFIX } from '#cli/config/repository/files.ts';

// dependencies
export const HOOK_PACKAGES: ReadonlySet<string> = new Set(['husky', 'lefthook', 'lint-staged']);
export const REQUIREMENTS_FILE = /(?:^|\/)requirements[^/]*\.txt$/u;

// gspot pin
export const GSPOT_MISE_OPTIONS = { allow_low_downloads: 'true' } as const;
export const GSPOT_MISE_TOOL = 'npm:@gspothq/cli';
export const GSPOT_PACKAGES: readonly string[] = ['@gspothq/cli', '@gspothq/eslint-plugin'];
export const SETUP_NODE_VERSION = '24';

// package manager runners
export const GSPOT_PROGRAM = 'gspot';
const SETUP_NODE = `node@${SETUP_NODE_VERSION}`;
export const MISE_NODE_PIN_COMMAND = `mise use --pin ${SETUP_NODE}`;
export const PACKAGE_MANAGER_LABELS = { bun: 'Bun', npm: 'npm', pnpm: 'pnpm', yarn: 'Yarn', mise: 'mise' } as const;
export const PACKAGE_MANAGER_RUNNERS = {
    npm: {
        execArguments: ['exec', '--no', '--'],
        hasBinFolder: true,
        installCommand: 'npm install --save-dev --save-exact <package>@<version>',
    },
    pnpm: {
        execArguments: ['exec'],
        hasBinFolder: true,
        installCommand: 'pnpm add --save-dev --save-exact <package>@<version>',
    },
    yarn: {
        execArguments: ['exec', '--'],
        hasBinFolder: false,
        installCommand: 'yarn add --dev --exact <package>@<version>',
    },
    bun: {
        execArguments: ['x', '--no-install'],
        hasBinFolder: true,
        installCommand: 'bun add --dev --exact <package>@<version>',
    },
    mise: {
        execArguments: ['exec', '--'],
        hasBinFolder: false,
        installCommand: `mise use --pin ${Object.entries(GSPOT_MISE_OPTIONS)
            .map(([name, value]) => `--tool-option ${name}=${value}`)
            .join(' ')} npm:<package>@<version>`,
    },
} as const;
export const PNPM_WORKSPACE_INSTALL = 'pnpm add --workspace-root --save-dev --save-exact <package>@<version>';

// package managers
export const FROZEN_INSTALLS = {
    'package-lock.json': ['ci'],
    'pnpm-lock.yaml': ['install', '--frozen-lockfile'],
    'yarn.lock': ['install', '--frozen-lockfile'],
    'bun.lock': ['install', '--frozen-lockfile'],
    'bun.lockb': ['install', '--frozen-lockfile'],
    'uv.lock': ['sync', '--locked'],
} as const satisfies Partial<Record<(typeof LOCKFILES)[number]['file'], readonly string[]>>;
export const PACKAGE_MANAGERS = ['npm', 'bun', 'pnpm', 'yarn'] as const;
export const PACKAGE_MANAGER_HASH_SUFFIX = '+sha';
export const YARN_BERRY_INSTALL = ['install', '--immutable'] as const;
export const YARN_BERRY_MAJOR = 2;
export const YARN_BERRY_VERSION = `${String(YARN_BERRY_MAJOR)}.0.0`;

// workspaces
export const LERNA_DEFAULT_PACKAGES = ['packages/*'] as const;
export const LERNA_FILE = 'lerna.json';
export const PNPM_WORKSPACE_FILE = 'pnpm-workspace.yaml';
export const RUSH_FILE = 'rush.json';
export const WORKSPACE_IGNORED_GLOBS = [`${ANY_FOLDER_PREFIX}${NODE_MODULES}`] as const;
