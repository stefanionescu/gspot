import { MERGE_CONFLICT } from '#tests/config/setup/sandboxes.ts';

// conflict markers
const HEADING_UNDERLINE = '='.repeat(7);
export const CONFLICT_MARKER_FILES = {
    'notes.txt': `intro\n${MERGE_CONFLICT}`,
    'heading.md': '=== Three signs\n<<<<<<<< eight signs\n',
    'support.rst': `Support
${HEADING_UNDERLINE}

Ask on the forum.
`,
    'license.md': `License
${HEADING_UNDERLINE}

${'>'.repeat(7)} branch
`,
} as const;

// local files
export const LOCAL_FILE_CASES = [
    {
        name: 'an example environment file belongs outside ignored folders',
        refused: [
            '.env',
            '.env.local',
            '.env.example.local',
            'nested/.dev.vars.production',
            'node_modules/.env.example',
        ],
        allowed: ['.env.example', 'nested/.env.example'],
    },
    {
        name: 'each scope has its own language folders',
        refused: [
            'python/.venv/lib/package.py',
            'python/nested/venv/lib/package.py',
            'python/deep/.venv/lib/package.py',
            'swift/.build/output.bin',
            'sibling/node_modules/package/index.js',
            'sibling/.dev.vars',
        ],
        allowed: [
            'python/node_modules/package/index.js',
            'swift/node_modules/package/index.js',
            'sibling/.venv/lib/package.py',
            '.venv/lib/package.py',
            '.build/output.bin',
            'python/source.py',
        ],
    },
    {
        name: 'a file without a language check can still be local',
        refused: ['python/.venv/cache.bin', 'swift/.build/value.dat'],
        allowed: ['python/data.bin', 'swift/data.dat'],
    },
] as const;
export const LOCAL_FILE_SCOPES = `[[scope]]
path = "python"
configurations = ["python"]
removed_configurations = { javascript = "This scope uses its own language tools without JavaScript dependencies." }
[[scope]]
path = "python/deep"
[[scope]]
path = "swift"
configurations = ["swift"]
removed_configurations = { javascript = "This scope uses its own language tools without JavaScript dependencies." }
[[scope]]
path = "sibling"
`;
