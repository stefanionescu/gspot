// config conflicts
export const INI_HEADING_CASES = [
    ['too long', '[sqlfluffbox]\nvalue = 3\n'],
    ['incomplete', '[sqlfluff\nvalue = 3\n'],
] as const;

// gspot pin
export const TRACKED_LOCKFILE_PIN = {
    files: {
        'package.json': '{"devDependencies":{"@gspothq/cli":"0.0.1"}}',
        'pnpm-lock.yaml': "lockfileVersion: '9.0'\n",
    },
    install: 'Run pnpm add --save-dev --save-exact @gspothq/cli@0.0.1.',
} as const;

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

// package managers
export const IGNORED_LOCKFILE = {
    files: {
        '.gitignore': 'pnpm-lock.yaml\n',
        'package.json': '{"private":true}',
        'package-lock.json': '{"lockfileVersion":3}\n',
        'pnpm-lock.yaml': "lockfileVersion: '9.0'\n",
    },
    packageManager: { name: 'npm' },
} as const;

// project scopes
export const NESTED_NEXT_APP = {
    files: {
        'backend/pyproject.toml': '[project]\nname = "backend"\n',
        'backend/main.py': 'VALUE = 1\n',
        'backend/admin/package.json': '{"name":"admin","private":true,"dependencies":{"next":"16.0.0"}}\n',
        'backend/admin/app/page.js': 'export const dynamic = "force-static";\n',
    },
    scopes: [
        { path: 'backend', configurations: ['python'] },
        { path: 'backend/admin', configurations: ['javascript', 'nextjs'] },
    ],
} as const;
export const PROJECT_FILE_FOLDERS = [
    ['api/package.json', 'package.json', 'api'],
    ['package.json', 'package.json', ''],
    ['services/billing/requirements-dev.txt', 'requirements*.txt', 'services/billing'],
    ['ios/App.xcodeproj/project.pbxproj', '*.xcodeproj', 'ios'],
    ['apps/web/supabase/config.toml', 'supabase/config.toml', 'apps/web'],
    ['requirements.txt.bak', 'requirements*.txt', undefined],
] as const;

// python dependencies
export const PYTHON_DEPENDENCY_CASES = [
    {
        name: 'PEP 621 table',
        path: 'pyproject.toml',
        source: '[project]\ndependencies = ["FastAPI>=1", "Friendly_Bard>=2"]\n',
    },
    {
        name: 'Poetry dependencies',
        path: 'pyproject.toml',
        source: `[tool.poetry.dependencies]
FaStApI = "^1"
"Friendly.Bard" = {version = "^2"}
python = "^3.12"
`,
    },
    {
        name: 'Poetry web group',
        path: 'pyproject.toml',
        source: `[tool.poetry.group.web.dependencies]
FASTAPI = {version = "^1", extras = ["standard"]}
"Friendly...__Bard" = "^2"
`,
    },
    {
        name: 'requirements extras',
        path: 'requirements.txt',
        source: `# Not a dependency: django
FastApi[standard]>=1 # web
Friendly_Bard>=2
--index-url https://example.com/simple
-r other.txt
`,
    },
    {
        name: 'requirements direct address',
        path: 'requirements-dev.txt',
        source: 'FaStApI @ https://example.com/fastapi.whl\nFriendly.Bard==2\n',
    },
    {
        name: 'Pipfile packages',
        path: 'Pipfile',
        source: `[packages]
fastAPI = {version = "*", extras = ["standard"]}
"Friendly--Bard" = "==2"
`,
    },
] as const;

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

// start runner
export const NESTED_LOCKFILE_RUNNER = {
    files: {
        'package.json': '{"devDependencies":{"@gspothq/cli":"0.0.0-test"}}',
        'web/package.json': '{"private":true}',
        'web/pnpm-lock.yaml': "lockfileVersion: '9.0'\n",
    },
    runner: 'npm',
} as const;
export const OPTIONAL_CLI_PIN = {
    files: { 'package.json': '{"optionalDependencies":{"@gspothq/cli":"0.0.0-test"}}' },
    specifier: '0.0.0-test',
    runner: 'npm',
} as const;

// workspaces
export const WORKSPACE_FILE_CASES = [
    { 'package.json': '{"workspaces":["packages/*"]}' },
    { 'package.json': '{"workspaces":{"packages":["packages/*"]}}' },
    { 'package.json': '{}', 'pnpm-workspace.yaml': 'packages: ["packages/*"]' },
    { 'package.json': '{}', 'lerna.json': '{"packages":["packages/*"]}' },
    {
        'rush.json':
            '{"projects":[{"packageName":"api","projectFolder":"packages/api"},{"packageName":"lint","projectFolder":"packages/lint"}]}',
    },
] as const;
