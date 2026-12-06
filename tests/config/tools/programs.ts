import type { ToolSearch } from '#cli/types/tools.ts';
import { TOOL_TIMEOUT_SECONDS_DEFAULT } from '#cli/config/settings/file.ts';

// malformed packages
export const MALFORMED_PACKAGES = {
    files: { 'app/package.json': '{"name":"app"', 'node_modules/teller/package.json': '{"name":"teller"' },
    errors: {
        installed: 'node_modules/teller/package.json:1:17 is not valid JSON: CloseBraceExpected. Fix the file.',
        project: 'app/package.json:1:14 is not valid JSON: CloseBraceExpected. Fix the file.',
    },
} as const;
export const TELLER_NPM_TOOL = {
    name: 'teller',
    kind: 'program',
    system: true,
    min_version: '2.0.0',
    installers: { npm: { name: 'teller' } },
} as const;
export const UNREADABLE_PACKAGE = {
    files: { 'node_modules/teller/package.json/.keep': '' },
    error: 'node_modules/teller/package.json could not be read. Check the file and its permissions.',
} as const;

// package inspection
export const SYSTEM_PLUGIN_REPORTS = [
    {
        name: 'installed',
        stdout: 'registered third-party plugins:\n  pytest-cov-7.1.0 at /project/.venv/pytest_cov/plugin.py',
        code: 0,
        inspection: { state: 'system', found: '7.1.0', minimumVersion: undefined },
        noted: undefined,
    },
    {
        name: 'absent',
        stdout: 'pytest 9.1.1',
        code: 0,
        inspection: { state: 'missing' },
        noted: 'pytest-cov',
    },
] as const;

// program inspection
const ROOT_PACKAGE = { 'package.json': '{"private":true}' };
export const NESTED_LOCKFILE_HELP = {
    files: {
        'apps/web/package.json': '{"private":true}',
        'apps/web/pnpm-lock.yaml': "lockfileVersion: '9.0'\n",
    },
    folder: 'apps/web',
    help: 'Run pnpm add --save-dev --save-exact vitest.',
} as const;
export const OUTDATED_TOOL = { name: 'teller', kind: 'program', system: true, min_version: '2.0.0' } as const;
export const OUTDATED_TOOL_CASES = [
    {
        source: 'an npm package of another name',
        fields: { installers: { npm: { name: 'teller-cli' } } },
        files: { ...ROOT_PACKAGE, 'app/package.json': '{"devDependencies":{"teller-cli":"1.0.0"}}' },
        help: {
            root: 'Install teller 2.0.0 or later.',
            project: 'Raise teller-cli to 2.0.0 or later in package.json, then install the project dependencies.',
        },
    },
    {
        source: 'no npm installer',
        fields: { installers: {} },
        files: { ...ROOT_PACKAGE, 'app/package.json': '{"devDependencies":{"teller":"1.0.0"}}' },
        help: {
            root: 'Install teller 2.0.0 or later.',
            project: 'Raise teller to 2.0.0 or later in package.json, then install the project dependencies.',
        },
    },
    {
        source: 'its own install help',
        fields: { installers: {}, install_help: 'Install teller from its vendor.' },
        files: { ...ROOT_PACKAGE, 'app/package.json': '{"devDependencies":{"teller":"1.0.0"}}' },
        help: { root: 'Install teller from its vendor.', project: 'Install teller from its vendor.' },
    },
] as const;
export const PROJECT_TOOL_HELP = {
    files: {
        'pnpm-lock.yaml': '',
        'package.json': '{"packageManager":"pnpm@10.0.0"}',
        'app/package.json': '{"devDependencies":{"vitest":"4.0.0"}}',
        'lib/package.json': '{"optionalDependencies":{"vitest":"4.0.0"}}',
    },
    helps: {
        '': 'Run pnpm add --save-dev --save-exact vitest.',
        app: 'Install the project dependencies first: node_modules is missing in app.',
        lib: 'Install the project dependencies first: node_modules is missing in lib.',
    },
} as const;

// tool search
export const TOOL_SEARCH_DEFAULTS = {
    repository: { index: [], files: [] },
    settings: { tool_timeout_seconds: TOOL_TIMEOUT_SECONDS_DEFAULT },
} satisfies Pick<ToolSearch, 'repository' | 'settings'>;

// tool versions
export const VERSION_OUTPUTS = [
    {
        name: 'text without a version',
        toolArguments: ['--line', 'unrecognized output'],
        state: 'error',
        found: undefined,
        note: 'unrecognized output',
    },
    {
        name: 'a version on stderr',
        toolArguments: ['--stderr', '3.8.1\n'],
        state: 'system',
        found: '3.8.1',
        note: undefined,
    },
    {
        name: 'a version between color codes',
        toolArguments: ['--line', 'version-teller \u{1B}[1;36m3.8.1\u{1B}[0m using more'],
        state: 'system',
        found: '3.8.1',
        note: undefined,
    },
] as const;
