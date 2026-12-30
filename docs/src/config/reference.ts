import { CLI_REFERENCE } from '@gspothq/cli/reference';
import type { CheckNeed } from '#docs/types/reference.ts';

// check pages
export const CHECKS_DESCRIPTION = 'Look up when each check runs and what it reports.';
export const CHECKS_OPENING = `The [stage](${CLI_REFERENCE.routes.stage}) tells you when gspot runs a check. The [level](${CLI_REFERENCE.routes.levels}) tells you the minimum setting it needs. Run \`gspot explain <check>\` to see whether a check applies to your project.\n`;
export const CHECK_FIX_MESSAGE = 'Run `gspot check --fix <file>` to apply automatic fixes to one file.';
export const CHECK_NEEDS_LABELS = {
    build: 'a build',
    dependencies: 'the installed npm dependencies',
    docker: 'a running Docker daemon',
    network: 'network access',
    'project-code': 'loads your code',
    'python-environment': "the project's Python environment",
} as const satisfies Record<CheckNeed, string>;
export const CHECK_RUN_LABELS = {
    once: 'once for the repository',
    scope: 'once per scope',
    files: '',
    history: '',
} as const;
export const REFUSED_FORM_LABEL = 'Use `gspot ignore` for this tool.';
export const REFUSED_SUPPRESSION_MESSAGE = '\n\nUse `gspot ignore` for this check. gspot rejects suppression comments.';
export const SUPPRESSIONS_CHECK = 'gspot/suppressions';
export const SUPPRESSION_FORMS_HEADING = 'Suppression forms';
export const EXCEPTIONS_HEADING = 'Exceptions';

// ci page
const GITHUB_BASE_LABELS = [
    ['pull_request', 'GitHub pull request'],
    ['merge_group', 'GitHub merge queue'],
    ['push', 'GitHub push'],
] as const;
const GITLAB_BASE_LABELS = [
    ['merge_request_event', 'GitLab merge request'],
    ['push', 'GitLab push'],
] as const;
export const CI_BASE_ROWS = [
    ...GITHUB_BASE_LABELS.map(([event, label]) => ({ label, base: `\${{ ${CLI_REFERENCE.ci.bases.github[event]} }}` })),
    ...GITLAB_BASE_LABELS.map(([event, label]) => ({ label, base: `$${CLI_REFERENCE.ci.bases.gitlab[event]}` })),
    {
        label: 'Bitbucket Pipelines',
        href: 'https://support.atlassian.com/bitbucket-cloud/docs/variables-and-secrets/',
        base: '$BITBUCKET_PR_DESTINATION_COMMIT',
    },
    {
        label: 'Azure Pipelines',
        href: 'https://learn.microsoft.com/en-us/azure/devops/pipelines/build/variables',
        base: `origin/\${SYSTEM_PULLREQUEST_TARGETBRANCH#refs/heads/}`,
    },
    { label: 'Jenkins', href: 'https://www.jenkins.io/doc/book/pipeline/multibranch/', base: 'origin/$CHANGE_TARGET' },
    { label: 'Any other provider, such as CircleCI', base: '$(git merge-base origin/<default-branch> HEAD)' },
];

// command errors
export const ERROR_DESCRIPTIONS = {
    arguments: 'A command or option does not apply here. Check the command help and the current folder.',
    canceled: 'A signal stopped the command. Check `exitCode` for the signal exit code.',
    configuration:
        'gspot cannot load a TypeScript or JavaScript configuration file. Check any files or packages it extends.',
    filesystem: 'gspot cannot read a file or use its path.',
    git: 'A Git command failed.',
    install: 'gspot cannot install a tool.',
    parse: 'A file has invalid syntax or structure.',
    runtime: 'The installed version of Node.js or Bun is too old.',
    settings: 'A setting has an invalid name, value or combination.',
    tool: 'gspot cannot find or run a tool.',
    unexpected: 'An internal error stopped gspot. Add `--verbose` for details.',
    writing: 'gspot cannot write `gspot.toml` or a managed file.',
} as const satisfies Record<(typeof CLI_REFERENCE.errorCodes)[number], string>;

// command pages
export const COMMANDS_DESCRIPTION = 'Find the options, examples, and exit codes for each command.';
export const COMMANDS_OPENING = `Run commands from any folder in the Git repository. gspot reads \`gspot.toml\` at the root. Use the [command prefix for your installation](${CLI_REFERENCE.routes.install}#add-gspot), such as \`bun x --no-install gspot\` or \`mise exec -- gspot\`.\n\n`;
export const DEFINITION_HEADING = 'What it is';
export const ENVIRONMENT_VARIABLES: ReadonlyArray<[name: string, meaning: string]> = [
    ['`NO_COLOR`', 'A nonempty value disables color and prints a separate progress line for each slow check.'],
    ['`TERM`', 'Set to `dumb` for a separate progress line for each slow check.'],
    [
        '`XDG_CACHE_HOME`, `LOCALAPPDATA`',
        'These variables set the cache folder. Use an absolute path for `XDG_CACHE_HOME`.',
    ],
    [
        '`GIT_DIR`, `GIT_WORK_TREE`',
        'Git uses these paths to locate its repository and working tree. gspot resolves relative paths from the starting folder and clears both variables when checking a copy.',
    ],
    [
        '`VIRTUAL_ENV`',
        'An activated Python environment, such as one from Poetry or conda. The checks that need the Python environment of the project use it before the `.venv` folder of the project.',
    ],
    [
        '`GITHUB_TOKEN`',
        'A GitHub token for the release lookups of mise in `gspot init`, `gspot install`, and `gspot scan`. Without one, GitHub allows 60 lookups an hour.',
    ],
    [
        '`GITHUB_ACTIONS`',
        'When this variable is `true`, `gspot check` prevents tool output from running workflow commands. Each finding appears as an error annotation.',
    ],
];
export const ENVIRONMENT_VARIABLES_HEADING = 'Environment variables';
export const EXAMPLE_MESSAGE = '**Example**';
export const EXIT_CODES_HEADING = 'Exit codes';
export const EXIT_CODE_HEADING = 'Exit code';
export const GLOBAL_OPTIONS_HEADING = 'Global options';

// configuration pages
export const CONFIGURATION_GROUPS = Object.entries(CLI_REFERENCE.groups).map(([group, title]) => ({
    group,
    title,
    configurations: CLI_REFERENCE.configurations.filter((configuration) => configuration.group === group),
}));
// Some menu labels need a singular noun before "configuration".
export const CONFIGURATION_SUBJECTS = new Map([
    ['agents', 'Agent rule'],
    ['bash', 'Shell script'],
    ['commits', 'Commit message'],
    ['dependencies', 'Dependency'],
    ['docs', 'Documentation'],
    ['format', 'Formatting'],
    ['licenses', 'License'],
    ['secrets', 'Secret scanning'],
    ['translations', 'Translation'],
]);
export const CONFIGURATIONS_DESCRIPTION = 'Find the checks, tools, and settings for each configuration.';
export const ALL_FILES_LABEL = 'All files in the scope';
export const ALWAYS_SELECTED_MESSAGE = 'gspot selects this configuration in every project.';
export const CONDITION_SEPARATOR = ', or ';
export const CONFIGURATIONS_OPENING =
    'gspot selects configurations based on the files in each scope. Run `gspot list` to see which ones your project uses. ' +
    'Use `gspot add <name>` to add a configuration. To remove one, run `gspot remove <name> --reason "<why>"`.\n';
export const CONFIG_FILES_HEADING = 'Files gspot writes';
export const DEFAULTS_HEADING = 'Defaults set for other configurations';
export const IGNORED_PATHS_HEADING = 'Paths that must stay out of Git';
export const INSTALLED_HEADING = 'Installed when';
export const LOCAL_FILES_MESSAGE = 'The `repository/local-files` check reports any tracked file at these paths.';
export const RULES_OFF_HEADING = 'Lint rules turned off';
export const RULE_FILES_HEADING = 'Rules for coding agents';
export const RULE_FILE_HEADING = 'Rule file';
export const SELECTED_HEADING = 'How gspot selects it';
export const SELF_INSTALL_LABEL = ', install it yourself';
export const SETS_HEADING = 'What it sets';
export const SETTINGS_HEADING = 'Settings';
export const TOOLS_VERSIONS_HEADING = 'Tools and versions';

// content collections
export const DOCS_SOURCE_NAME = 'gspot-docs';
export const PAGES_FOLDER = 'src/content/docs';
export const REFERENCE_IDS_KEY = 'reference-ids';

// ESLint plugin pages
export const DEFAULT_OPTION_DESCRIPTION = 'See the example.';
export const ESLINT_FIX_MESSAGE = ' Run `eslint --fix` to apply automatic fixes.';
export const NO_CONFIG_MESSAGE = 'To use this rule, enable it in your ESLint configuration.';
export const PLUGIN_USAGE = {
    description: 'The gspot ESLint plugin adds rules for JavaScript, TypeScript, and the frameworks you use.',
    overview:
        'The gspot CLI installs the plugin for you. If you run ESLint separately, follow the installation steps below.',
    install: `\`\`\`shell
npm install --save-dev @gspothq/eslint-plugin eslint
\`\`\``,
    javascript: `Add a preset to \`eslint.config.mjs\`.

\`\`\`javascript
import gspot from '@gspothq/eslint-plugin';

export default [gspot.configs.recommended];
\`\`\``,
    typescript: `Install \`@typescript-eslint/parser\` and a supported version of TypeScript.
Enable \`projectService\` for rules that read types.

\`\`\`javascript
import gspot from '@gspothq/eslint-plugin';
import tsParser from '@typescript-eslint/parser';

export default [
    {
        ...gspot.configs.all,
        files: ['**/*.ts', '**/*.tsx'],
        languageOptions: { parser: tsParser, parserOptions: { projectService: true } },
    },
];
\`\`\``,
} as const;
export const RULE_TOPICS = {
    accessibility: {
        label: 'accessibility',
        description: 'Check labels, embedded content, and table headings in markup.',
    },
    assertions: {
        label: 'assertions in tests',
        description: 'Find assertions that cannot fail or that check the wrong value.',
    },
    aws: { label: 'AWS CDK', description: 'Review access, network and storage settings in AWS resource definitions.' },
    collections: {
        label: 'collections',
        description: 'Find overwritten entries, empty collections and mistakes when reading arrays or maps.',
    },
    comments: {
        label: 'comments',
        description: 'Find commented-out code, misplaced documentation and comments that interrupt imports.',
    },
    'control-flow': {
        label: 'control flow',
        description: 'Check switch cases, conditions and branches that make a function hard to follow.',
    },
    cryptography: {
        label: 'cryptography',
        description: 'Find code that uses unsafe defaults when handling sensitive values.',
    },
    functions: {
        label: 'functions',
        description:
            'Check function inputs and return values. See when to split a function that changes behavior based on an argument.',
    },
    layout: {
        label: 'code layout',
        description: 'Keep calls, conditions and their arguments together so readers can follow the statement.',
    },
    logic: {
        label: 'logic',
        description: 'Find bitwise operators in conditions and comparisons that can give the wrong result.',
    },
    networks: {
        label: 'networks',
        description: 'Check network requests for unsafe connection settings and unprotected data.',
    },
    promises: {
        label: 'promises',
        description: 'Check how asynchronous code starts work, awaits results and handles errors.',
    },
    react: { label: 'React', description: 'Check React component state, props and rendering.' },
    regex: {
        label: 'regular expressions',
        description: 'Find ambiguous regular expression anchors and patterns that are hard to review.',
    },
    security: {
        label: 'security',
        description: 'Check template rendering, escaping and other uses of untrusted input.',
    },
    servers: { label: 'servers', description: 'Check request limits, origin policies and error responses.' },
    structure: {
        label: 'code structure',
        description: 'Check imports across folder boundaries and find modules that only forward other imports.',
    },
    testing: { label: 'tests', description: 'Find tests that can finish without running their assertions.' },
    types: { label: 'types', description: 'Find redundant optional types and intersections that add no constraints.' },
    utilities: {
        label: 'utility libraries',
        description: 'Check utility imports and changes to objects that a shallow copy still shares.',
    },
    variables: { label: 'variables', description: 'Find shadowed names and assignments whose value is lost.' },
    vue: {
        label: 'Vue',
        description: 'Find class components and mixins to migrate to the Vue Composition API.',
    },
    web: { label: 'web security', description: 'Check resource integrity and the settings used to sanitize HTML.' },
} as const;
export const TYPE_INFORMATION_MESSAGE = ' This rule needs TypeScript type information.';

// heading levels
export const MINOR_HEADING_LEVEL = 4;
export const SUBSECTION_HEADING_LEVEL = 3;
export const TABLE_HEADING_LEVEL = 2;

// JSON output page
export const COMMAND_JSON_FIELDS = new Set(['exitCode', 'notes', 'version']);

// levels
export const LEVEL_ROWS = [
    {
        level: 'basic',
        description: CLI_REFERENCE.levelSummaries.basic,
        tools: 'None',
    },
    {
        level: 'all',
        description: CLI_REFERENCE.levelSummaries.all,
        tools: CLI_REFERENCE.allLevelTools.join(', '),
    },
];
export const LEVEL_SUGGESTION =
    '`basic` for existing projects and `all` for projects with stricter style and structure rules';

// reference markdown
export const LITERAL_CONSTRUCTS = ['htmlFlow', 'htmlText', 'autolink', 'attention', 'characterReference'];
export const OPTION_FLAG = /(?<![\w-])--(?:[a-z][a-z-]*)?(?![\w-])/gu;
export const SECTION_HEADING = /^## /mu;

// reference paths
export const REFERENCE_FOLDERS = Object.fromEntries(
    (['commands', 'settings', 'configurations', 'checks', 'eslintPlugin'] as const).map((name) => [
        name,
        CLI_REFERENCE.routes[name].slice(CLI_REFERENCE.routes.reference.length, -1),
    ]),
) as Record<'commands' | 'settings' | 'configurations' | 'checks' | 'eslintPlugin', string>;

// schema text
export const SCHEMA_TYPE_LABELS: Readonly<Record<string, string>> = {
    string: 'Text',
    integer: 'Whole number',
    number: 'Number',
    boolean: '`true` or `false`',
    array: 'List',
    object: 'Table',
    // A rule table checks each rule through a preprocess step, so its schema reports a transform.
    transform: 'Table',
};
export const SENTENCE_END = /[.\n]$/u;

// settings pages
export const SETTINGS_DESCRIPTION = 'Find a setting, its default, and where you can change it.';
export const ANGLE_BRACKETS = /[<>]/gu;
export const BANNED_NAME_MESSAGE = `See [Allow a specific name](${CLI_REFERENCE.routes.changeSettings}#allow-a-specific-name) for an exact-name exception.\n\n`;
export const CATEGORY_PLACEHOLDER = '<category>';
export const LANGUAGE_PLACEHOLDER = '<language>';
export const LISTED_VALUES_LIMIT = 12;
export const MONOREPOS_SCOPE_MESSAGE = `See [Monorepos](${CLI_REFERENCE.routes.monorepos}) for how a scope inherits settings.\n\n`;
export const REASONED_VALUE_LABEL = '`{ value = …, reason = "…" }`';
export const TOP_LEVEL_ANCHOR = 'top-level-settings';
export const TOP_LEVEL_HEADING = 'Top-level settings';

// shared headings
export const CHECKS_HEADING = 'What it checks';
export const HELP_HEADING = 'What to do';
export const LINT_RULES_HEADING = 'Lint rules';
export const PURPOSE_HEADING = 'What it does';
