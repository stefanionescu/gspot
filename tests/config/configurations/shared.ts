import { CLEAN_BASH_SCRIPT } from '#tests/config/setup/languages.ts';

// bash sandbox
export const BASH_SANDBOX = {
    executable: ['scripts/a.sh', 'scripts/b.sh', 'scripts/build.sh'],
    cleanSource: CLEAN_BASH_SCRIPT,
    configurations: ['bash', 'javascript'],
    files: {
        'scripts/a.sh': CLEAN_BASH_SCRIPT,
        'scripts/b.sh': CLEAN_BASH_SCRIPT,
        'scripts/build.sh': CLEAN_BASH_SCRIPT,
        'package.json': '{"private":true}\n',
    },
} as const;

// bun project
export const BUN_PROJECT_FILES = {
    'package.json': JSON.stringify({
        name: 'shop',
        private: true,
        dependencies: { zod: '^4.1.0', react: '19.1.0', 'react-dom': '19.0.0' },
        devDependencies: { typescript: '0.0.0-test' },
    }),
    'bun.lock': JSON.stringify({
        lockfileVersion: 1,
        workspaces: {
            '': {
                name: 'shop',
                dependencies: { zod: '^4.0.0', react: '19.1.0', 'react-dom': '19.0.0', 'left-pad': '1.3.0' },
            },
        },
        packages: {
            zod: ['zod@4.0.5', '', {}, 'sha512-a'],
            react: ['react@19.1.0', '', {}, 'sha512-b'],
            'react-dom': ['react-dom@19.0.0', '', {}, 'sha512-c'],
            'left-pad': ['left-pad@1.3.0', '', {}, 'sha512-d'],
        },
    }),
} as const;

// generator outputs
export const BINARY_OUTPUT_HEX = '00ff8047454e455241544544';
export const CLOUDFLARE_ENV_SOURCE = 'interface CloudflareEnv {}\n';
export const DATABASE_SCHEMAS = ['public', 'private', 'audit'] as const;
export const GENERATOR_CASES = [
    { configuration: 'drizzle', check: 'drizzle/stale-migrations', output: 'migrations/0000_initial.sql', tables: '' },
    {
        configuration: 'supabase',
        check: 'supabase/stale-types',
        output: 'database.ts',
        tables: '[supabase]\ntypes_file = "database.ts"\n',
    },
] as const;
export const PROJECT_NOTES = 'Keep project notes\n';
export const SUPABASE_TYPES_OUTPUT = 'export type Database = { public: { Tables: {} } };\n';
export const UNTRACKED_NOTES = 'Keep untracked notes\n';

// gitattributes
export const LINGUIST_GENERATED_PATTERN = 'emitted/** linguist-generated\n';

// syntax positions
const BROKEN_ASSET_CONTENTS = 'App/Assets.xcassets/Logo.imageset/Contents.json';
export const BROKEN_JSON_SAMPLE = {
    files: { [BROKEN_ASSET_CONTENTS]: `${'\n'.repeat(11)}{` },
    finding: { file: BROKEN_ASSET_CONTENTS, line: 12, column: 2, rule: 'syntax' },
} as const;
export const BROKEN_TOML_SAMPLE = {
    files: { 'mise.toml': `${'\n'.repeat(39)}[tools` },
    finding: { file: 'mise.toml', line: 40, column: 7, rule: 'syntax' },
} as const;
