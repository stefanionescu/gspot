import { BASE_FLAG } from '#cli/config/engine.ts';
import { NODE_PROGRAM } from '#cli/config/system.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import type { CiProvider } from '#cli/types/repository.ts';
import { GENERATED_HEADER_MARK } from '#cli/config/repository/files.ts';
import { GITLAB_CI_FOLDER, LFS_GUARD_PREFIX, GITHUB_WORKFLOWS_FOLDER } from '#cli/config/repository/setup.ts';

// agent rule files
export const ALL_LEVEL_MARKER = '<!-- level: all -->';
export const BLANK_LINE = '\n\n';
export const COMMANDS_HEADING = '## Commands';
export const FOLDER_RULE_LINE = 'A rule marked `in <folder>/` applies only to files in that folder.';
export const GENERATED_FILES_LINE =
    'Do not edit generated files. If `gspot/generated-files` fails, review the diff, correct the settings in `gspot.toml`, then run `gspot install`.';
export const HOOK_REPORT_SENTENCE =
    'If the commit hook fails, fix the reported problems and stage the fixes before you retry.';
export const MARKDOWN_HEADING = /^(#{1,5}) /u;
export const PUSH_CHECK_SENTENCE = 'Before you push, run `gspot check --base origin/HEAD`.';
export const RULES_HEADING = '# Rules';
export const RULE_FIT_LINE = 'Read each rule below that applies to your task.';
export const RULE_OPENING_PREFIX = 'Read this rule ';
export const RULE_PRECEDENCE_LINE = 'If two rules conflict, follow the more specific rule.';
export const SETTINGS_EDIT_LINES = [
    'Use `gspot set` or `gspot unset` to change a setting. Use `gspot unignore` to remove an exception.',
    '',
    'If `gspot check` suggests a new configuration, ask the user first. Once they agree, run the suggested `gspot add` command and `gspot install`.',
    'Get approval before running `gspot ignore` or `gspot remove`. Explain the exception with `--reason`.',
    'Ask before adding other records such as `[[command_check]]` to `gspot.toml` by hand.',
    '',
    'Run `gspot install` after editing `gspot.toml`, a package manifest, or a TypeScript configuration file.',
] as const;
export const STAGED_CHECK_SENTENCE =
    'Stage only your changes and run `gspot check --staged --only commit` before you finish.';

// ci workflow
export const CHECKOUT_OPTIONS = { 'fetch-depth': 0, 'persist-credentials': false } as const;
export const CI_BASE_VARIABLE = 'GSPOT_CI_BASE';
export const CI_BASE_ARGUMENTS = `${BASE_FLAG} "\${${CI_BASE_VARIABLE}}"`;
const CI_DIFF_MESSAGE = 'gspot install changed files. Run gspot install, then commit the files that it changed.';
// GitLab caches only paths inside the project folder, so the job keeps its caches there and leaves them out of the diff.
const GITLAB_CACHE_FOLDER = '.cache';
export const CI_DIFF_LINES = {
    github: ['git add --intent-to-add -- .', `git diff --exit-code || { echo "::error::${CI_DIFF_MESSAGE}"; exit 1; }`],
    gitlab: [
        `git add --intent-to-add -- . ':(exclude)${GITLAB_CACHE_FOLDER}/'`,
        `git diff --exit-code || { echo "${CI_DIFF_MESSAGE}"; exit 1; }`,
    ],
} as const;
export const CI_EXAMPLE_TEST_CHECKS = ['vitest/tests'] as const;
export const GITHUB_WORKFLOW = `${GITHUB_WORKFLOWS_FOLDER}gspot.yml`;
export const GITLAB_WORKFLOW = `${GITLAB_CI_FOLDER}gspot.yml`;
export const CI_FILES = { github: GITHUB_WORKFLOW, gitlab: GITLAB_WORKFLOW } as const satisfies Record<
    CiProvider,
    string
>;
export const CI_JOB_NAME = 'lint';
export const CI_PINS = {
    mise: { version: '2026.12.0' },
    actions: {
        checkout: {
            name: 'actions/checkout',
            sha: '3d3c42e5aac5ba805825da76410c181273ba90b1',
            version: 'v7.0.1',
        },
        mise: {
            name: 'jdx/mise-action',
            sha: '2d8d4cafcbd33be2ea37d2b6f5ad595363d1f1ca',
            version: 'v5.1.1',
        },
    },
    githubRunners: {
        linux: { label: 'ubuntu-24.04', arch: 'x64' },
        macos: { label: 'macos-26', arch: 'arm64' },
    },
} as const;
export const CI_STEP_NAMES = {
    checkout: 'Check out source',
    mise: 'Set up mise',
    setup: 'Set up the project',
    projectInstall: 'Install project dependencies',
    install: 'Install gspot tools',
    check: 'Lint',
    test: 'Test',
    gspot: 'Install gspot',
} as const;
export const CI_TIMEOUT_MINUTES = 60;
export const GITHUB_EVENT_BASES = {
    pull_request: 'github.event.pull_request.base.sha',
    merge_group: 'github.event.merge_group.base_sha',
    push: 'github.event.before',
} as const;
export const GITHUB_BASE_EXPRESSION = `\${{ github.event_name == 'pull_request' && ${GITHUB_EVENT_BASES.pull_request} || github.event_name == 'merge_group' && ${GITHUB_EVENT_BASES.merge_group} || ${GITHUB_EVENT_BASES.push} }}`;
export const GITHUB_CONCURRENCY = {
    group: `\${{ github.workflow }}-\${{ github.event_name == 'pull_request' && github.ref || github.run_id }}`,
    'cancel-in-progress': `\${{ github.event_name == 'pull_request' }}`,
} as const;
export const GITHUB_EVENTS = { push: { branches: ['**'] }, pull_request: {}, merge_group: {} } as const;
export const GITHUB_EXPRESSION_MESSAGE =
    'GitHub expands "${{" in a workflow command before the shell runs it. Remove "${{" from ci.setup_command and from the scope paths.';
export const GITHUB_PUSH_CONDITION =
    "github.event_name != 'push' || github.ref_name == github.event.repository.default_branch";
export const GITLAB_EVENT_BASES = {
    merge_request_event: 'CI_MERGE_REQUEST_DIFF_BASE_SHA',
    push: 'CI_COMMIT_BEFORE_SHA',
} as const;
export const GITLAB_BASE_LINE = `${CI_BASE_VARIABLE}="\${${GITLAB_EVENT_BASES.merge_request_event}:-\${${GITLAB_EVENT_BASES.push}:-}}"`;
const GITLAB_MISE_FOLDER = `${GITLAB_CACHE_FOLDER}/mise`;
export const GITLAB_CACHE = {
    key: { files: [GSPOT_PATHS.miseProject, GSPOT_PATHS.miseLockfile] },
    paths: [`${GITLAB_MISE_FOLDER}/`],
} as const;
export const GITLAB_MISE_IMAGE = `ghcr.io/jdx/mise:${CI_PINS.mise.version}-debian`;
export const GITLAB_RULES = [
    { if: '$CI_PIPELINE_SOURCE == "merge_request_event"', interruptible: true },
    { if: '$CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH', interruptible: false },
] as const;
export const GITLAB_VARIABLES = {
    GIT_DEPTH: '0',
    MISE_DATA_DIR: `$CI_PROJECT_DIR/${GITLAB_MISE_FOLDER}/data`,
    MISE_CACHE_DIR: `$CI_PROJECT_DIR/${GITLAB_MISE_FOLDER}/cache`,
} as const;
export const TEST_CHECK_NAME = 'tests';

// generated header
export const GENERATED_HEADER_TEXT = `${GENERATED_HEADER_MARK}. Do not edit this file; change gspot.toml, then run gspot install.`;
export const PYRIGHT_CONFIG_FILE = 'pyrightconfig.json';
export const SLASH_COMMENT_EXTENSIONS = new Set(['.mjs', '.jsonc']);
export const SLASH_COMMENT_FILES = new Set([PYRIGHT_CONFIG_FILE]);

// git hooks
// Starting a package manager costs a hook about 150 ms. This assignment finds gspot and gives a command check the same PATH.
export const BIN_FOLDER_START = {
    program: NODE_PROGRAM,
    prefix: 'PATH="$PWD/node_modules/.bin:$PATH" ',
    command: 'gspot',
};
export const COMMIT_MESSAGE_PATH_LINES = [
    'case "$1" in /*|[A-Za-z]:*) message=$1 ;; *) message="$PWD/$1" ;; esac',
    'if command -v cygpath >/dev/null 2>&1; then message=$(cygpath -w "$message"); fi',
    'set -- "$message"',
] as const;
export const HOOK_PROGRAM_MISSING =
    "<program> is not on the PATH that this Git client gives hooks ($PATH). Start the client from a terminal, or add <program>'s folder to its PATH.";
export const LFS_MISSING_GUARD = `${LFS_GUARD_PREFIX}{ echo 'This repository uses Git LFS. Install git-lfs, then run git lfs install --skip-repo.' >&2; exit 2; }`;
export const PUSH_INPUT_REPLAY = String.raw`printf '%s\n' "$input" | `;
export const PUSH_INPUT_SAVE = 'input=$(cat)';
// Yarn Plug'n'Play keeps packages out of node_modules, so its loader file shows that the project is installed.
export const YARN_PNP_FILE = '.pnp.cjs';
