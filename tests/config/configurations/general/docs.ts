// documented paths
export const DOC_FENCE_PATH_CASES = [
    { info: 'title="example.sh"', language: 'sh', reported: false },
    { info: 'start=1\ttitle="example.sh"', language: 'sh', reported: false },
    { info: '', language: 'text', reported: false },
    { info: '', language: 'sh', reported: true },
    { info: 'description="title=example.sh"', language: 'console', reported: true },
] as const;
const MDX_GUIDE = `import Example from './example.ts';

# Guide

Read \`./missing.ts\`.

<Example />
`;
export const MISSING_PATH_CASES = [
    {
        name: 'a code block title identifies an example only in the document that shows it',
        files: {
            'guide.md': `Put the instructions in \`NOTES.md\`. Read \`./NOTES.md\` first.

\`\`\`markdown title="NOTES.md"
Read example.md.
\`\`\`
`,
            'other.md': 'Read `NOTES.md`.\n',
        },
        paths: undefined,
        findings: [
            { file: 'guide.md', line: 1, path: './NOTES.md' },
            { file: 'other.md', line: 1, path: 'NOTES.md' },
        ],
    },
    {
        name: 'document names without a folder resolve across the project but explicit paths stay relative',
        files: {
            'docs/guide.md': `Read \`RULES.md\`, \`./RULES.md\` and \`GLOSSARY.md\`.
See **setup.MDX**, intro.md and \`draft.md\`.
Use Node.js 24.1.0, example.com, \`tools.markdownlint.rules\` and \`*.md\`.

\`\`\`sh
cat RULES.md
\`\`\`
`,
            'docs/intro.md': '',
            'rules/RULES.md': '',
            '.gitignore': 'draft.md\n',
        },
        paths: undefined,
        findings: [
            { file: 'docs/guide.md', line: 1, path: './RULES.md' },
            { file: 'docs/guide.md', line: 1, path: 'GLOSSARY.md' },
            { file: 'docs/guide.md', line: 2, path: 'setup.MDX' },
            { file: 'docs/guide.md', line: 6, path: 'RULES.md' },
        ],
    },
    {
        name: 'Bun file commands validate tracked paths without treating them as package scripts',
        files: {
            'guide.md': 'Run `bun run scripts/build.ts` and `bun run scripts/missing.ts`.\n',
            'scripts/build.ts': 'console.info("built");\n',
        },
        paths: undefined,
        findings: [{ file: 'guide.md', line: 1, path: 'scripts/missing.ts' }],
    },
    {
        name: 'a path in an .mdx page that names no tracked file is reported',
        files: {
            'docs/guide.mdx': MDX_GUIDE,
            'docs/example.ts': '',
        },
        paths: ['docs/guide.mdx'],
        findings: [{ file: 'docs/guide.mdx', line: 5, path: './missing.ts' }],
    },
    {
        name: 'wildcard examples are skipped; bold, italic and code paths are checked',
        files: {
            'a.md': 'Outputs use `src/*.ts`.\nSee **src/missing.ts** and `src/gone.ts`.\n',
            'src/here.ts': '',
        },
        paths: ['a.md'],
        findings: [
            { file: 'a.md', line: 2, path: 'src/missing.ts' },
            { file: 'a.md', line: 2, path: 'src/gone.ts' },
        ],
    },
    {
        name: 'leaves inline link targets to lychee, and checks prose, code spans, and reference definitions',
        files: {
            'a.md': `See [the guide](docs/missing.md "Guide"), ![logo](<img/missing logo.png>), and docs/gone.md.
Write \`[the guide](docs/code.md)\`.

[guide]: docs/absent.md
`,
        },
        paths: ['a.md'],
        findings: [
            { file: 'a.md', line: 1, path: 'docs/gone.md' },
            { file: 'a.md', line: 2, path: 'docs/code.md' },
            { file: 'a.md', line: 4, path: 'docs/absent.md' },
        ],
    },
    {
        name: 'gitignored paths and paths inside ignored folders count as present; others are reported',
        files: {
            'a.md': 'Build `output/report.json` and `app/cache`.\nSee `app/absent.ts`, `app/private.ts`, `.next/types/routes.d.ts`, and `src/gone.ts`.\n',
            '.gitignore': '/output/report.json\n.next/\n',
            'app/.gitignore': `cache/
*.ts
!private.ts
`,
            'src/here.ts': '',
        },
        paths: ['a.md'],
        findings: [
            { file: 'a.md', line: 2, path: 'app/private.ts' },
            { file: 'a.md', line: 2, path: 'src/gone.ts' },
        ],
    },
] as const;
// The index lists app/(marketing)/.gitignore before app/.gitignore, and Git still applies the deeper file last.
export const NESTED_GITIGNORE_FILES = {
    'app/.gitignore': '*.ts\n',
    'app/(marketing)/.gitignore': '!page.ts\n',
    'app/(marketing)/guide.md': 'See `./page.ts` and `./layout.ts`.\n',
} as const;
export const RELATIVE_PATH_FILES = {
    'docs/guide.md': `See \`./examples/good.ts\`, \`../src/here.ts\`, and \`src/here.ts\`.
See \`./examples/gone.ts\` and \`../src/gone.ts\`.
See \`./src/here.ts\` and \`./missing/\`.
`,
    'docs/examples/good.ts': '',
    'src/here.ts': '',
} as const;

// documented tasks
export const COVERAGE_CHECK_TABLES = `[[command_check]]
id = "tests/coverage"
command = ["true"]
paths = ["tests/**"]
stage = "manual"
`;
export const DOC_TASK_FILES = {
    'root.md':
        'Run `mise run root-mise`, `npm run root-js`, and `bun run root-js`.\nRun `mise run root-js`, `bun run root-mise`, and `npm run child-js`.\n',
    'package.json': '{"private":true,"scripts":{"root-js":"true"}}\n',
    'mise.toml': '[tasks.root-mise]\nrun = "true"\n',
    'app/guide.md':
        'Run `mise run root-mise`, `mise run child-mise`, `npm run child-js`, and `yarn run child-js`.\nRun `npm run root-js` and `bun run sibling-js`.\n',
    'app/package.json': '{"private":true,"scripts":{"child-js":"true"}}\n',
    'app/mise.toml': '[tasks.child-mise]\nrun = "true"\n',
    'app/nested/guide.md': 'Run `npm run child-js` and `bun run child-js`.\n',
    'app/empty/guide.md': 'Run `npm run child-js`.\n',
    'app/empty/package.json': '{"private":true}\n',
    'sibling/guide.md': 'Run `npm run sibling-js`.\nRun `pnpm run child-js` and `mise run child-mise`.\n',
    'sibling/package.json': '{"private":true,"scripts":{"sibling-js":"true"}}\n',
} as const;
export const DOC_TASK_FINDINGS = [
    { file: 'app/empty/guide.md', line: 1, command: 'npm run child-js' },
    { file: 'app/guide.md', line: 2, command: 'npm run root-js' },
    { file: 'app/guide.md', line: 2, command: 'bun run sibling-js' },
    { file: 'root.md', line: 2, command: 'mise run root-js' },
    { file: 'root.md', line: 2, command: 'bun run root-mise' },
    { file: 'root.md', line: 2, command: 'npm run child-js' },
    { file: 'sibling/guide.md', line: 2, command: 'pnpm run child-js' },
    { file: 'sibling/guide.md', line: 2, command: 'mise run child-mise' },
] as const;
export const EXTERNAL_COMMAND_GUIDE = `Run commands from the repository root.

\`\`\`shell
gspot init --from ../api/gspot.toml
curl -fsSL -o ../team.toml https://raw.githubusercontent.com/acme/policies/<commit>/gspot.toml
gh api "repos/acme/policies/contents/gspot.toml?ref=<commit>" -H "Accept: application/vnd.github.raw" > ../team.toml
cat ./src/here.ts ./src/missing.ts
\`\`\`

An Accept: application/vnd.github.raw header does not hide src/absent.ts.
See \`../src/missing.ts\` beside \`../src/here.ts\`.
`;
export const MALFORMED_TASK_FILES = [
    {
        path: 'package.json',
        text: '{broken',
        files: { 'a.md': 'Run `bun run build`.\n', 'package.json': '{}' },
    },
    {
        path: 'mise.toml',
        text: '[tasks',
        files: { 'a.md': 'Run `bun run build`.\n', 'mise.toml': '' },
    },
] as const;
export const MISE_TASK_SOURCES = [
    {
        name: 'default file tasks in an alternate task folder',
        tasks: ['docs'],
        files: { 'mise-tasks/docs/_default': '#!/usr/bin/env bash\ntrue\n' },
    },
    {
        name: 'string tasks, command lists, and task aliases in mise.toml',
        tasks: ['lint', 'format', 'compile', 'verify', 'validate'],
        files: {
            'mise.toml': `tasks.lint = "true"
tasks.format = ["true"]
[tasks.build]
alias = "compile"
run = "true"
[tasks.test]
alias = ["verify", "validate"]
run = "true"
`,
        },
    },
    {
        name: 'file tasks with nested names',
        tasks: ['setup', 'docs:build'],
        files: {
            '.mise/tasks/setup': '#!/usr/bin/env bash\ntrue\n',
            '.mise/tasks/docs/build': '#!/usr/bin/env bash\ntrue\n',
        },
    },
    {
        name: 'file tasks named without their extension',
        tasks: ['lint'],
        files: { '.mise/tasks/lint.sh': '#!/usr/bin/env bash\ntrue\n' },
    },
    {
        name: 'tasks in conf.d files',
        tasks: ['included-task'],
        files: { '.mise/conf.d/project.toml': '[tasks.included-task]\nrun = "true"\n' },
    },
] as const;
