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
export const BLACK_PROJECT = `[project]
name = "app"

[tool.black]
line-length = 100
`;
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
export const GITLAB_HOOK_JOB = `lint:
  script:
    - pre-commit run --all-files
`;
export const GITLAB_REFERENCES = `spec:
  inputs:
    stage:
      default: test
---
.base:
  script: echo ready
quality:
  script:
    - !reference [.base, script]
    - eslint src
`;
export const JSON_PRE_COMMIT_RUNS = {
    files: {
        '.pre-commit-config.yaml': '{"repos": [{"hooks": [{"id": "eslint"}]}]}\n',
    },
    rows: [['.pre-commit-config.yaml', 1, 'pre-commit', 'eslint']],
};
export const LINT_WORKFLOW = `jobs:
  lint:
    steps:
      - name: run eslint
        uses: actions/checkout@v4
      - run: |
          npm ci
          bun run lint
`;
export const LOCAL_LINT_HOOKS = `repos:
  - repo: local
    hooks:
      - id: check-eslint-settings
        entry: ./scripts/check_settings.py
      - id: inclusive-language
        language: pygrep
        entry: (black|white)list|eslint
`;
export const MISE_FORMAT_TASKS = `[tasks.format]
run = "prettier --write ."

[tasks.tidy]
run = "dprint fmt"
`;
export const MISE_LINT_SCRIPT = `#!/usr/bin/env bash
#MISE description="Run eslint"
eslint .
`;
export const MISE_LINT_TASKS = `[tasks.format]
run = "prettier --write ."

[tasks.build]
run = ["tsc -b"]

[tasks.run]
run = ["ruff check"]
`;
export const RUFF_HOOKS = `repos:
  - repo: https://github.com/astral-sh/ruff-pre-commit
    hooks:
      - id: ruff-format
      - id: mypy
`;
export const SKIPPED_HOOKS = `ci:
  skip: [ruff, prettier]
repos:
  - repo: https://github.com/astral-sh/ruff-pre-commit
    hooks:
      - id: ruff
      - id: ruff
  - repo: local
    hooks:
      - id: local-prettier
        entry: npx prettier --write
      - id: eslint
        entry: npm run lint:files
`;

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
