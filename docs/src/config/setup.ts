import { SITE_TITLE } from '#docs/config/site.ts';
import cliPackage from '#cli-package' with { type: 'json' };
import { LEVEL_SUGGESTION } from '#docs/config/reference.ts';
import eslintPluginPackage from '#eslint-plugin-package' with { type: 'json' };
import { DOCS_PATHS, CLI_REFERENCE, MISE_RELEASE_HOSTS } from '@gspothq/cli/reference';

// setup runbook
const GSPOT_PACKAGES = [cliPackage.name, eslintPluginPackage.name];
const CLI_SPECIFIER = `${cliPackage.name}@${cliPackage.version}`;
const ADD_COMMANDS = CLI_REFERENCE.setup
    .map(({ label, add, prerequisites }) =>
        [
            `   - ${label}:`,
            ...prerequisites.map(
                (command) => `first \`${command}\`, unless a mise file of the repository pins Node.js, then`,
            ),
            `\`${add}@${cliPackage.version}\``,
        ].join(' '),
    )
    .join('\n');
const BEFORE_YOU_START = `## Before you start

Check the programs that gspot needs, and compare each version with its minimum:

- Git: \`git rev-parse --show-toplevel\` prints the root folder of the user's repository.
- Node.js ${CLI_REFERENCE.runtimeMinimums.node} or newer: \`node --version\`.
- npm ${CLI_REFERENCE.packageManagerMinimums.npm} or newer: \`npm --version\`. Instead of npm, a repository that uses pnpm needs
  pnpm ${CLI_REFERENCE.packageManagerMinimums.pnpm} or newer, and one that uses Bun needs Bun ${CLI_REFERENCE.packageManagerMinimums.bun} or newer. A Yarn project needs npm.
- mise ${CLI_REFERENCE.installerMinimums.mise} or newer: \`mise --version\`. mise installs uv and the tools that do not come from npm or PyPI.

When a program is missing or older, tell the user which one, and wait until they install it. Node.js 22 comes with an
older npm, which \`npm install --global npm@latest\` replaces. [The mise docs](https://mise.jdx.dev/installing-mise.html)
show how to install mise, and [What you need](${DOCS_PATHS.install}#what-you-need) covers a setup without it.`;
const DOCUMENTATION = `## Documentation

- [Troubleshooting](${DOCS_PATHS.troubleshooting})
- [Commands](${DOCS_PATHS.commands})
- [gspot.toml settings](${DOCS_PATHS.settings})
- [JSON output](${DOCS_PATHS.jsonOutput})
- [Uninstall](${DOCS_PATHS.install}#uninstall)`;
const EVALUATION_HEADING = 'Try gspot';
// The /agents page shows this opening of "Try gspot" as the first steps of the runbook.
export const EVALUATION_START = `## ${EVALUATION_HEADING}

\`gspot scan\` sets gspot up in a temporary copy of the committed and staged files, runs the checks there, and changes
no file in the user's repository.

1. Install the dependencies of the user's project, such as with \`npm ci\` or \`uv sync --locked\`, so that the type checks
   find its types.
2. Tell the user that the scan downloads linters with npm, uv, and mise, and that mise installs them for the whole
   machine. Run \`npx --yes ${CLI_SPECIFIER} scan\`, or \`bun x ${CLI_SPECIFIER} scan\` without npx. Allow the first scan
   several minutes to download every tool.`;
const EVALUATION = `${EVALUATION_START}
   - Exit code 0: stdout holds the report, with or without findings, and stderr holds the progress.
   - Another exit code: the scan stopped, and stderr says why. When the repository tracks no files, ask the user to
     commit them, then scan again. When it has a \`gspot.toml\`, gspot is set up already: tell the user, and stop.
3. Sort the example findings of each category in the report into real problems, false positives, and style choices.
4. Tell the user the findings of each category, the files to format, the tools with their megabytes and seconds, and
   the tool configs that \`gspot init\` deletes. Then ask which level they want, and wait for the answer:
   - ${CLI_REFERENCE.levelSummaries.basic} It is the default.
   - ${CLI_REFERENCE.levelSummaries.all} It also installs a few more tools.

   Recommend ${LEVEL_SUGGESTION}. The level also decides which of the existing tool configs gspot replaces.`;
export const EVALUATION_PROMPT = `Show me what gspot would find in my repository. Fetch ${DOCS_PATHS.setup}, follow "${EVALUATION_HEADING}", and change nothing until I answer.`;
const LANGUAGE_CONFIGURATIONS = CLI_REFERENCE.configurations.filter(({ group }) => group === 'language');
export const LANGUAGE_LIST = new Intl.ListFormat('en', { type: 'conjunction' }).format(
    LANGUAGE_CONFIGURATIONS.map(({ title }) => title),
);
const LANGUAGE_PROGRAMS = LANGUAGE_CONFIGURATIONS.map(({ title, tools }) => ({
    title,
    programs: tools.filter(({ kind }) => kind === 'program').map(({ name }) => name),
})).filter(({ programs }) => programs.length > 0);
// A GitHub release download answers with a redirect to release-assets.githubusercontent.com, so a firewall that allows
// only the release hosts blocks it.
export const MISE_HOST_LIST = new Intl.ListFormat('en', { type: 'conjunction' }).format(
    [...MISE_RELEASE_HOSTS, 'release-assets.githubusercontent.com'].map((host) => `\`${host}\``),
);
const OVERVIEW = `# ${SITE_TITLE}

${cliPackage.description}

gspot sets up linters, formatters, and type checkers for the languages and frameworks in a repository, and pins each
tool that it installs. It writes the config files of those tools from one settings file, \`gspot.toml\`, and runs the
tools before each commit and push, through Git hooks, and in CI. It also writes \`AGENTS.md\` and rule files that tell
coding agents how to write code that passes the checks.

This runbook sets up ${cliPackage.name} ${cliPackage.version} in the user's repository. Follow its steps in order, and run every command from the
root folder of that repository. When a command fails in a way that its step does not cover, stop, and show the user the
command, its exit code, and its output.`;
const RELEASE_AGE_HEADING = 'If the package manager refuses the version';
// Each package manager names its refusal of a version younger than its minimum release age in its own words.
export const RELEASE_AGE_EXCLUSIONS = [
    {
        label: 'pnpm',
        key: 'minimumReleaseAgeExclude',
        file: 'pnpm-workspace.yaml',
        refusal: 'ERR_PNPM_NO_MATURE_MATCHING_VERSION',
        lang: 'yaml',
        lines: ['minimumReleaseAgeExclude:', ...GSPOT_PACKAGES.map((name) => `  - '${name}'`)],
    },
    {
        label: 'Bun',
        key: 'install.minimumReleaseAgeExcludes',
        file: 'bunfig.toml',
        refusal: 'blocked by minimum-release-age',
        lang: 'toml',
        lines: [
            '[install]',
            `minimumReleaseAgeExcludes = [${GSPOT_PACKAGES.map((name) => JSON.stringify(name)).join(', ')}]`,
        ],
    },
    {
        label: 'npm',
        key: 'min-release-age-exclude',
        file: '.npmrc',
        refusal: `No matching version found for ${CLI_SPECIFIER} with a date before`,
        lang: 'ini',
        lines: GSPOT_PACKAGES.map((name) => `min-release-age-exclude[]=${name}`),
    },
    {
        label: 'Yarn',
        key: 'npmPreapprovedPackages',
        file: '.yarnrc.yml',
        refusal: 'are quarantined',
        lang: 'yaml',
        lines: ['npmPreapprovedPackages:', ...GSPOT_PACKAGES.map((name) => `  - '${name}'`)],
    },
] as const;
const RELEASE_AGE_REFUSALS = RELEASE_AGE_EXCLUSIONS.map(({ label, refusal }) => `- ${label}: \`${refusal}\``).join(
    '\n',
);
const RELEASE_AGE_SNIPPETS = RELEASE_AGE_EXCLUSIONS.map(({ label, file, lang, lines }) =>
    [`- ${label}, in \`${file}\`:`, '', `  \`\`\`${lang}`, ...lines.map((line) => `  ${line}`), '  ```'].join('\n'),
).join('\n\n');
const RELEASE_AGE = `## ${RELEASE_AGE_HEADING}

Some package managers refuse a version until it is a set age, and the add command of "Set up gspot" fails with:

${RELEASE_AGE_REFUSALS}

Ask the user whether the gspot packages may skip that wait. With their consent, add them to the setting of the package
manager, then run the add command again:

${RELEASE_AGE_SNIPPETS}`;
const START_COMMANDS = new Intl.ListFormat('en', { type: 'disjunction' }).format(
    CLI_REFERENCE.setup.map(({ start }) => `\`${start}\``),
);
const SETUP = `## Set up gspot

Follow "${EVALUATION_HEADING}" first, unless you already did, so that you have the scan report and the level that the user
chose.

1. When \`git status --porcelain\` prints anything, ask the user to commit or stash their work, and wait until it prints
   nothing. \`gspot init\` deletes the tool configs that it replaces, and runs only when Git holds each one unchanged at
   \`HEAD\`.
2. Add gspot ${cliPackage.version} with the package manager of the repository, or with mise when the repository has no
   \`package.json\`. The lines under "Next steps" in the scan report, up to the \`gspot init\` line, are the commands for
   this repository:
${ADD_COMMANDS}

   In a pnpm workspace, which has \`pnpm-workspace.yaml\` in the root folder, put \`--workspace-root\` after \`pnpm add\`.
   When the package manager refuses the version as too new, follow "${RELEASE_AGE_HEADING}" below.

   Start each later gspot command with the prefix of the package manager: ${START_COMMANDS}. This runbook writes \`gspot\` for short. Then \`gspot --version\` prints \`${cliPackage.version}\`.
3. Run \`gspot init --level <level>\`, and allow it several minutes. Without asking, it writes \`gspot.toml\` and the
   generated files, deletes the tool configs that it replaces, installs the tools, and turns on the Git hooks.
   - Exit code 0: every tool is installed, and the last line starts with \`Next:\`.
   - Exit code 1: a tool is missing, and the lines before \`Next:\` name it and the reason. Show the user, fix the cause
     with them, then run \`gspot install\`, which exits with 0 once every tool is installed.
   - Another exit code: init stopped, and stderr says why. When it names a config that Git does not hold unchanged at
     \`HEAD\`, go back to step 1. When \`gspot.toml\` exists, fix the cause, then run \`gspot install\` instead of
     \`gspot init\`.

   Then \`gspot doctor\` exits with 0 when the tools and the Git hooks are ready. With exit code 1, it names each
   missing tool or hook: run \`gspot install\`, and show the user what \`gspot doctor\` still reports.
4. Clear the old tool setup that the \`keep\`, \`lint folders\`, and \`lint commands\` sections of the \`gspot init\`
   output list. Each line there names a file and what to do with it, and \`gspot/conflicting-configs\` fails the setup
   commit on each line that remains.
   - After you edit \`package.json\`, run the install command of the package manager, then \`gspot install\`.
   - Do not run \`gspot check --fix\` on the whole repository, because it rewrites many files, and each then fails on
     its old findings.
5. Commit the setup. Check that \`git status --short\` lists only the files that steps 2 to 4 changed, then run
   \`git add -A\` and \`git commit -m "chore: set up gspot"\`.
   - Leave AI session links, such as a \`Claude-Session:\` trailer, out of the message, because \`commits/references\`
     fails the commit on them at every level. At level \`all\`, \`commits/commitlint\` also requires a
     \`<type>: <subject>\` first line.
   - Exit code 0: \`git log -1 --oneline\` shows the commit.
   - Exit code 1: the Git hook printed findings, each with a \`help:\` line, and a \`fix:\` line when a fixer can change
     the file. Fix or ignore each one as step 6 shows, then run \`git add -A\` and commit again, without \`--no-verify\`.
6. Run \`gspot check\`. It checks every file, and ends with a summary line such as
   \`Failed: 4 checks with 8 findings. Passed: 28 checks. Skipped: 9 checks.\` Exit code 0 means that every check
   passed, and 1 means that findings remain.
   - Each old finding fails the next commit that touches its file. \`gspot check --only push\` lists the findings that
     fail every push until they are fixed or ignored, such as those of \`typescript/tsc\` and the tests.
   - Show the user the findings by check and rule, and ask which to fix and which to ignore.
   - Ignore one with \`gspot ignore '<check>' --rule '<rule>' --paths '<path>' --reason "<why>"\`, and leave out
     \`--rule\` for a check without lint rules. An ignore also hides new findings of that rule in those paths.
7. Do not push: the user pushes. Tell the user:
   - the level, the configurations in \`gspot.toml\`, and the summary line of \`gspot check\`
   - the findings that block a push, each ignore with its reason, and any tool that is still missing
   - that CI stays off, and that [CI](${DOCS_PATHS.ci}) shows how to run gspot in their pipeline`;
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
export const SETUP_RUNBOOK = `${[OVERVIEW, BEFORE_YOU_START, EVALUATION, SETUP, RELEASE_AGE, SUPPORT, DOCUMENTATION].join('\n\n')}\n`;

// llms.txt
// llms.txt names the site, says when an agent picks gspot, sends an agent that sets gspot up to the runbook, then lists
// the docs pages.
export const LLMS_OPENING = `# ${SITE_TITLE}

> ${cliPackage.description}

## When to use gspot

Use gspot when a repository needs its linters, formatters, type checks, Git hooks, and coding agent rules set up in one
step, with the same checks in CI. \`gspot init\` finds the languages and frameworks, installs and pins each tool, writes
the tool configs and \`AGENTS.md\` from one \`gspot.toml\`, and turns on the Git hooks. It supports ${LANGUAGE_LIST}.

To set up gspot in a repository, fetch [setup.md](${DOCS_PATHS.setup}) and follow its steps.`;
// A page under the folder of one reference page, such as the page of one configuration, is listed by that page.
export const REFERENCE_INDEX = /\/index$/u;
