import { SITE_TITLE } from '#docs/config/site.ts';
import type { CheckNeed } from '#docs/types/reference.ts';
import cliPackage from '#cli-package' with { type: 'json' };
import { DOCS_PATHS, DOCS_ROUTES, CLI_REFERENCE } from '@gspothq/cli/reference';

// check pages
export const CHECKS_OPENING = `The [stage](${DOCS_ROUTES.stage}) says when a check runs, and the [level](${
    DOCS_ROUTES.levels
}) says which setting of \`level\` turns it on. \`gspot explain <check>\` shows its state in your repository.\n`;
export const CHECK_FIX_MESSAGE = '`gspot check --fix` fixes what it can.';
export const CHECK_NEEDS_LABELS = {
    build: 'a build',
    dependencies: 'the installed npm dependencies',
    docker: 'a running Docker daemon',
    network: 'network access',
    'project-code': 'loads your code',
    'python-environment': 'the Python environment of the project',
} as const satisfies Record<CheckNeed, string>;
export const CHECK_RUN_LABELS = {
    once: 'once for the repository',
    scope: 'once per scope',
    files: '',
    history: '',
} as const;
export const REFUSED_FORM_LABEL = 'Refused; use `gspot ignore`';
export const REFUSED_SUPPRESSION_MESSAGE = '\n\nA suppression comment is refused; use `gspot ignore`.';
export const SUPPRESSIONS_CHECK = 'gspot/suppressions';
export const SUPPRESSION_FORMS_HEADING = 'Suppression forms';
export const TURN_OFF_HEADING = 'Turn it off';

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

// command pages
export const COMMANDS_OPENING = `gspot reads the \`gspot.toml\` at the top of the Git repository, so you can run it from any folder. Start each command the way [your repository installs gspot](${DOCS_ROUTES.install}#add-gspot), such as \`bun x --no-install gspot\` or \`mise exec -- gspot\`.\n\n`;
export const DEFINITION_HEADING = 'What it is';
export const ENVIRONMENT_VARIABLES: ReadonlyArray<[name: string, meaning: string]> = [
    [
        '`NO_COLOR`',
        'Any nonempty value turns color off, and replaces the progress line of a check run with a line for each check that runs long.',
    ],
    ['`TERM`', 'When `dumb`, replaces the progress line of a check run with a line for each check that runs long.'],
    [
        '`XDG_CACHE_HOME`, `LOCALAPPDATA`',
        'The cache folder, as an absolute path. gspot ignores any other `XDG_CACHE_HOME`.',
    ],
    [
        '`GIT_DIR`, `GIT_WORK_TREE`',
        'The Git repository and its work tree, as Git reads them. gspot resolves a relative path from the folder where it starts, and runs Git in a check copy without them.',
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
        'When `true`, `gspot check` keeps tool output from running workflow commands, and prints each finding as an error annotation.',
    ],
];
export const ENVIRONMENT_VARIABLES_HEADING = 'Environment variables';
export const EXAMPLE_MESSAGE = 'For example:';
export const EXIT_CODES_HEADING = 'Exit codes';
export const EXIT_CODE_HEADING = 'Exit code';
export const GLOBAL_OPTIONS_HEADING = 'Global options';

// configuration pages
export const ALL_FILES_LABEL = 'All files in the scope';
export const ALWAYS_SELECTED_MESSAGE = 'Always.';
export const CONDITION_SEPARATOR = ', or ';
export const CONFIGURATIONS_OPENING =
    'gspot selects configurations from the files of each scope. `gspot add <name>` and ' +
    '`gspot remove <name>` change the selection, and `gspot list` shows it.\n';
export const CONFIG_FILES_HEADING = 'Files gspot writes';
export const DEFAULTS_HEADING = 'Defaults set for other configurations';
export const IGNORED_PATHS_HEADING = 'Paths that must stay out of Git';
export const INSTALLED_HEADING = 'Installed when';
export const LOCAL_FILES_MESSAGE = '`repository/local-files` reports a tracked file at these paths.';
export const RULES_OFF_HEADING = 'Lint rules turned off';
export const RULE_FILES_HEADING = 'Rules for coding agents';
export const RULE_FILE_HEADING = 'Rule file';
export const SELECTED_HEADING = 'Selected when';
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
export const ESLINT_FIX_MESSAGE = ' `eslint --fix` fixes it.';
export const NO_CONFIG_MESSAGE = 'No config turns it on; turn it on in your ESLint config.';
export const TOPIC_LABELS = {
    accessibility: 'Accessibility',
    assertions: 'Assertions',
    aws: 'AWS CDK',
    collections: 'Collections',
    comments: 'Comments',
    'control-flow': 'Control flow',
    cryptography: 'Cryptography',
    functions: 'Functions',
    layout: 'Code layout',
    logic: 'Logic',
    networks: 'Networks',
    promises: 'Promises',
    react: 'React',
    regex: 'Regular expressions',
    security: 'Security',
    servers: 'Servers',
    structure: 'Code structure',
    testing: 'Tests',
    types: 'Types',
    utilities: 'Utility libraries',
    variables: 'Variables',
    vue: 'Vue',
    web: 'Web',
} as const;
export const TYPE_INFORMATION_MESSAGE = ' It reports nothing without the type information of a TypeScript project.';

// heading levels
export const MINOR_HEADING_LEVEL = 4;
export const SUBSECTION_HEADING_LEVEL = 3;
export const TABLE_HEADING_LEVEL = 2;

// JSON output page
export const COMMAND_JSON_FIELDS = new Set(['exitCode', 'notes', 'version']);

// levels
const LEVEL_ADVICE = {
    basic: 'an existing codebase',
    all: 'a new repository or one that coding agents write',
} as const;
export const LEVEL_ROWS = [
    {
        level: 'basic',
        description: `${CLI_REFERENCE.levelSummaries.basic} Choose it for ${LEVEL_ADVICE.basic} or a first try, where a wrong finding on correct code costs the most.`,
        tools: 'None',
    },
    {
        level: 'all',
        description: `${CLI_REFERENCE.levelSummaries.all} Choose it for ${LEVEL_ADVICE.all}, where the code can follow the strict style rules from the start.`,
        tools: CLI_REFERENCE.allLevelTools.join(', '),
    },
];
const LEVEL_SUGGESTION = `\`basic\` for ${LEVEL_ADVICE.basic}, and \`all\` for ${LEVEL_ADVICE.all}`;

// reference markdown
export const LITERAL_CONSTRUCTS = ['htmlFlow', 'htmlText', 'autolink', 'attention', 'characterReference'];
export const OPTION_FLAG = /(?<![\w-])--(?:[a-z][a-z-]*)?(?![\w-])/gu;
export const SECTION_HEADING = /^## /mu;

// reference paths
export const REFERENCE_FOLDERS = Object.fromEntries(
    (['commands', 'settings', 'configurations', 'checks', 'eslintPlugin'] as const).map((name) => [
        name,
        DOCS_ROUTES[name].slice(DOCS_ROUTES.reference.length, -1),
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
export const ANGLE_BRACKETS = /[<>]/gu;
export const BANNED_NAME_MESSAGE = `See [Accept a banned name](${DOCS_ROUTES.changeSettings}#accept-a-banned-name) for an exact-name exception.\n\n`;
export const CATEGORY_PLACEHOLDER = '<category>';
export const LANGUAGE_PLACEHOLDER = '<language>';
export const LISTED_VALUES_LIMIT = 12;
export const MONOREPOS_SCOPE_MESSAGE = `See [Monorepos](${DOCS_ROUTES.monorepos}) for how a scope inherits settings.\n\n`;
export const REASONED_VALUE_LABEL = '`{ value = …, reason = "…" }`';
export const TOP_LEVEL_ANCHOR = 'top-level-settings';
export const TOP_LEVEL_HEADING = 'Top-level settings';

// setup text
export const CURL_COMMAND = 'curl -fsSL';
export const LLMS_COMMAND = `${CURL_COMMAND} ${DOCS_PATHS.llms}`;
export const AGENT_PROMPT = `Set up gspot in my repository. Run ${LLMS_COMMAND} and follow its steps.`;
const DOCUMENTATION = `## Documentation

- [Troubleshooting](${DOCS_PATHS.troubleshooting})
- [Commands](${DOCS_PATHS.commands})
- [gspot.toml settings](${DOCS_PATHS.settings})
- [JSON output](${DOCS_PATHS.jsonOutput})
- [Uninstall](${DOCS_PATHS.install}#uninstall)`;
const EVALUATION_HEADING = 'Try gspot';
const SCAN_COMMAND = `npx --yes ${cliPackage.name}@${cliPackage.version} scan`;
const EVALUATION = `## ${EVALUATION_HEADING}

Follow these steps when the user wants to see what gspot finds before setting it up. The scan runs on a temporary
copy of the user's repository and changes no file in it.

1. Tell the user that the scan downloads linters with npm, uv, and mise, and that mise installs them for the whole
   machine. The first scan downloads every tool, so it is slower than later scans.
2. Tell the user that the scan reads the files in the Git index, which are the committed files and the staged changes,
   and the Git hooks that the repository runs. It leaves out other untracked files and unstaged edits, and it needs a
   Git repository.
3. Install the dependencies of the user's project first, so that the type checks can find its types.
4. From the root folder of the user's repository, run \`${SCAN_COMMAND} --json > "\${TMPDIR:-/tmp}/gspot-scan.json"\`.
5. Read \`.totals\`, \`.categories\`, \`.filesToFormat\`, \`.notRun\`, \`.leftOut\`, \`.cost\`, and \`.plan.deleted\` with
   \`jq\`. \`.plan.deleted\` lists the tool configs that \`gspot init\` deletes. Read \`.checks\` only to look at single
   findings.
6. Sort the example findings of each category into real problems, false positives, and style choices.
7. Tell the user the numbers: the findings of each kind, the files that need formatting, the number of tools, the
   megabytes, and the seconds that each tool took. Name the tool configs that \`gspot init\` deletes.
   Then recommend ${LEVEL_SUGGESTION}.`;
export const EVALUATION_PROMPT = `Show me what gspot would find in my repository. Run \`${LLMS_COMMAND}\`, follow "${EVALUATION_HEADING}", and change nothing until I answer.`;
const LANGUAGE_CONFIGURATIONS = CLI_REFERENCE.configurations.filter(({ group }) => group === 'language');
export const LANGUAGE_LIST = new Intl.ListFormat('en', { type: 'conjunction' }).format(
    LANGUAGE_CONFIGURATIONS.map(({ title }) => title),
);
const LANGUAGE_PROGRAMS = LANGUAGE_CONFIGURATIONS.map(({ title, tools }) => ({
    title,
    programs: tools.filter(({ kind }) => kind === 'program').map(({ name }) => name),
})).filter(({ programs }) => programs.length > 0);
const OVERVIEW = `# ${SITE_TITLE}

${cliPackage.description}

gspot sets up linters, formatters, and type checkers for the languages and frameworks in a repository, and pins each
tool that it installs. It writes the config files of those tools from one settings file, \`gspot.toml\`, and runs the
tools before each commit and push, through Git hooks, and in CI. It also writes \`AGENTS.md\` and rule files that tell
coding agents how to write code that passes the checks.

These steps cover ${cliPackage.name} ${cliPackage.version}. gspot needs Git, Node.js ${CLI_REFERENCE.runtimeMinimums.node} or newer,
npm ${CLI_REFERENCE.packageManagerMinimums.npm}, pnpm ${CLI_REFERENCE.packageManagerMinimums.pnpm}, or Bun ${CLI_REFERENCE.packageManagerMinimums.bun} or newer, and mise. Node.js 22 comes with an older npm,
so run \`npm install --global npm@latest\` there.`;
export const RELEASE_AGE_EXCLUSIONS = [
    { label: 'pnpm', key: 'minimumReleaseAgeExclude', file: 'pnpm-workspace.yaml' },
    { label: 'Bun', key: 'install.minimumReleaseAgeExcludes', file: 'bunfig.toml' },
    { label: 'npm', key: 'min-release-age-exclude', file: '.npmrc' },
    { label: 'Yarn', key: 'npmPreapprovedPackages', file: '.yarnrc.yml' },
] as const;
const SETUP = `## Set up gspot

Run every command from the root folder of the user's repository. Without mise, the user installs each tool that
\`gspot init\` names, because a missing tool stops every commit. A \`packageManager\` field in \`package.json\` needs
mise, because gspot runs that version through it.

Some package managers refuse a version until it is a set age, as pnpm 11 does for one day by default. In that case,
let gspot's two packages, @gspothq/cli and @gspothq/eslint-plugin, install right away by adding them to
${new Intl.ListFormat('en', { type: 'conjunction' }).format(
    RELEASE_AGE_EXCLUSIONS.map(({ label, key, file }) => `${key} in ${file} for ${label}`),
)}.

1. Add gspot to the repository, pinned to one exact version. Use the package manager of the repository, or mise when
   the repository has no \`package.json\`:
${CLI_REFERENCE.setup.map(({ label, add }) => `   - ${label}: \`${add}\``).join('\n')}

${CLI_REFERENCE.setup.flatMap(({ label, prerequisites }) => prerequisites.map((command) => `   With ${label}, run \`${command}\` first, so that gspot runs on a supported Node.js version.`)).join('\n')}
   Start every gspot command after this one with ${new Intl.ListFormat('en', { type: 'disjunction' }).format(
       CLI_REFERENCE.setup.map(({ start }) => `\`${start}\``),
   )}.
2. Skip this step when you followed "${EVALUATION_HEADING}". Otherwise run \`gspot scan\`. It changes nothing in the
   repository. Show the user what it found, and what \`gspot init\` will do at the default level.
3. Ask the user which level they want, and wait for the answer.
   - ${CLI_REFERENCE.levelSummaries.basic} It is the default.
   - ${CLI_REFERENCE.levelSummaries.all} It also installs a few more tools.

   Suggest ${LEVEL_SUGGESTION}.
   The level also decides which of the existing tool config files in the repository gspot replaces.
4. Run \`gspot init --level <level>\`. It deletes the tool configs that it replaces, and refuses to run until Git holds
   each one unchanged at \`HEAD\`, so ask the user to commit their work first. It prints what it will do, then writes
   \`gspot.toml\`, the generated files, and the Git hooks without asking. Then it installs the tools and turns on the
   hooks. If it names a program that it cannot install, tell the user. \`gspot doctor\` lists what is missing. CI stays
   off: the user calls gspot from their own pipeline, as ${DOCS_PATHS.ci} shows, or runs
   \`gspot set ci.enabled true\` to let gspot write one.
   Later, \`gspot add <configuration>\` turns on the checks of another language or framework, and
   \`gspot remove <configuration> --reason "<why>"\` turns them off.
5. Delete the old tool settings that gspot reports as conflicts: each line under \`lint commands\` in the output of
   \`gspot init\` says what to do. After you edit \`package.json\`, run the install command of the package manager and
   \`gspot install\`. Do not run \`gspot check --fix\` on the whole repository, because it rewrites many files, and each
   then fails on its old lint findings.
6. Commit the setup files with the hooks on, then fix each file as you touch it. The setup commit passes once you delete
   what \`gspot/conflicting-configs\` reports and fix or ignore the findings of the files that it stages, such as
   \`package.json\`. Fix what the hook reports, and commit again.
7. Run \`gspot check\`, and show the user the summary line, which holds \`Passed:\`. Each old finding fails the
   commit that touches its file, and the first push fails until the checks that read the whole project pass, which
   \`gspot check --only push\` shows. For each of these, ask the user whether to fix it or ignore it with
   \`gspot ignore '<check>' --rule '<rule>' --paths '<path>' --reason "<why>"\`. An ignore also hides new findings of that
   rule in those paths.
8. Tell the user what gspot added, which level is set, which checks run, which findings are left, and what you ignored.`;
const SUPPORT = `## Supported languages and frameworks

- Languages: ${LANGUAGE_LIST}. Files in other
  languages, such as Go, Rust, or Java, get only the checks that run on every repository, such as the secret scan and
  the spell check.
- Frameworks and tools: ${new Intl.ListFormat('en', { type: 'conjunction' }).format(
    CLI_REFERENCE.configurations
        .filter(({ group }) => group !== 'language' && group !== 'general')
        .map(({ title }) => title),
)}.
- The tools that gspot runs for each language:
${LANGUAGE_PROGRAMS.map(({ title, programs }) => `  - ${title}: ${programs.join(', ')}`).join('\n')}
- gspot does not detect or replace other linters and formatters, such as oxlint and oxfmt. Those keep running as before.`;
export const LLMS_TEXT = `${[OVERVIEW, SUPPORT, EVALUATION, SETUP, DOCUMENTATION].join('\n\n')}\n`;

// shared headings
export const CHECKS_HEADING = 'What it checks';
export const HELP_HEADING = 'What to do';
export const LINT_RULES_HEADING = 'Lint rules';
export const PURPOSE_HEADING = 'What it does';
