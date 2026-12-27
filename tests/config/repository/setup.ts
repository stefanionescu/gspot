// config conflicts
export const COMMITLINT_KEY_SAMPLE = {
    files: { '.commitlintrc.json': '{}', 'package.json': '{"commitlint":{}}' },
    conflicts: [
        { tool: 'commitlint', path: 'package.json', shared: true, key: 'commitlint', pointer: true },
        { tool: 'commitlint', path: '.commitlintrc.json', shared: false },
    ],
} as const;
export const INI_HEADING_CASES = [
    ['too long', '[sqlfluffbox]\nvalue = 3\n'],
    ['incomplete', '[sqlfluff\nvalue = 3\n'],
] as const;

// lint commands
export const DEFAULT_TASK_RUNS = {
    files: {
        '.mise/tasks/build/_default': '#!/usr/bin/env bash\neslint .\n',
        '.husky/pre-commit': 'mise run build\n',
    },
    rows: [
        ['.husky/pre-commit', 1, 'hook', 'mise run build', 'eslint'],
        ['.mise/tasks/build/_default', 2, 'mise-task', 'eslint .', 'eslint'],
    ],
};
export const ESLINT_CONFIG_RUNS = {
    files: {
        'lefthook.jsonc': `{
    // ESLint runs before each commit.
    "pre-commit": { "commands": { "lint": { "run": "eslint ." } } }
}
`,
        '.config/mise.toml': '[tasks.lint]\nrun = "eslint ."\n',
    },
    rows: [
        ['lefthook.jsonc', 3, 'hook', 'eslint'],
        ['.config/mise.toml', 2, 'mise-task', 'eslint'],
    ],
};
export const ESLINT_SCRIPT_RUNS = {
    files: {
        Jenkinsfile: `node {
    sh 'npx eslint .'
    // sh 'npx eslint .'
}
`,
        '.husky/pre-commit': 'npm test # eslint .\n',
    },
    rows: [['Jenkinsfile', 2, 'ci', 'eslint']],
};
export const JSON_PRE_COMMIT_RUNS = {
    files: {
        '.pre-commit-config.yaml': '{"repos": [{"hooks": [{"id": "eslint"}]}]}\n',
    },
    rows: [['.pre-commit-config.yaml', 1, 'pre-commit', 'eslint']],
};

// repository setup
export const LINKED_RUFF_SECTION = {
    tool: 'ruff',
    path: 'pyproject.toml',
    shared: true,
    table: 'tool.ruff',
} as const;
export const SIMPLE_GIT_HOOKS_PACKAGES = [
    {
        text: '{"simple-git-hooks":{"pre-commit":"echo authored"}}',
        hooks: [{ kind: 'simple-git-hooks' as const, path: 'package.json', files: [] }],
    },
    { text: '{}', hooks: [] },
];
