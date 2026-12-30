import { CLI_REFERENCE } from '@gspothq/cli/reference';
import { SITE_VERSION } from '#docs/config/changelog.ts';
import cliPackage from '#cli-package' with { type: 'json' };
import { SITE_TITLE, VERSIONED_SCAN_COMMAND } from '#docs/config/site.ts';
import eslintPluginPackage from '#eslint-plugin-package' with { type: 'json' };
import { LEVEL_SUGGESTION, CONFIGURATION_GROUPS } from '#docs/config/reference.ts';

// setup runbook
const GSPOT_PACKAGES = [cliPackage.name, eslintPluginPackage.name];
const CLI_SPECIFIER = `${cliPackage.name}@${SITE_VERSION}`;
const ADD_COMMANDS = CLI_REFERENCE.setup
    .map(({ label, add, start, prerequisites }) => {
        const steps = prerequisites.map(
            (command) => `If the project does not pin Node.js in mise, run \`${command}\` first.`,
        );
        steps.push(`Run \`${add}@${SITE_VERSION}\`. Use \`${start}\` for later commands.`);
        return `   - **${label}**\n\n     ${steps.join('\n     ')}`;
    })
    .join('\n');
const BEFORE_YOU_START = `## Before you start

Run \`git rev-parse --show-toplevel\` and work in the folder it prints.
Check whether the project already has \`gspot.toml\`.

If the file exists, the project already uses gspot. Skip the rest of this guide.
For a fresh clone, follow [Set up a clone](${CLI_REFERENCE.urls.install}#set-up-a-clone).
To check the existing setup, use \`gspot check\` instead of \`gspot scan\`.

If the file is missing, scan a copy before you install gspot. The scan can run project code and download tools.
Confirm that the user trusts the project and allows downloads. Tools installed by mise stay on the computer.

Check the versions before you scan.

- Run \`node --version\`. Use Node.js ${CLI_REFERENCE.runtimeMinimums.node} or later.
- Check the project's package manager with \`--version\`. Use Bun ${CLI_REFERENCE.packageManagerMinimums.bun},
  npm ${CLI_REFERENCE.packageManagerMinimums.npm} or pnpm ${CLI_REFERENCE.packageManagerMinimums.pnpm} or later.
  Yarn projects need npm for the lint tools.
- Run \`mise --version\`. Use mise ${CLI_REFERENCE.recommendedMiseVersion} or later for reliable downloads.
  [Installation requirements](${CLI_REFERENCE.urls.install}#what-you-need) cover setups without mise.

Report missing programs and versions to the user. Get permission before installing or upgrading anything globally.`;
const DOCUMENTATION = `## Documentation

- [Troubleshooting](${CLI_REFERENCE.urls.troubleshooting})
- [Commands](${CLI_REFERENCE.urls.commands})
- [gspot.toml settings](${CLI_REFERENCE.urls.settings})
- [JSON output](${CLI_REFERENCE.urls.jsonOutput})
- [Uninstall](${CLI_REFERENCE.urls.install}#uninstall)`;
const EVALUATION_HEADING = 'Try gspot';
export const EVALUATION_START = `## ${EVALUATION_HEADING}

The scan checks a copy of the last commit with your staged changes. It skips unstaged edits, builds, and tests.

1. Check for missing project dependencies. If any are missing, ask before installing them from the lockfile.
2. Run \`${VERSIONED_SCAN_COMMAND.replace('<version>', () => SITE_VERSION)}\`.`;
const EVALUATION = `${EVALUATION_START}
   If Bun is unavailable, run \`npx --yes ${CLI_SPECIFIER} scan\`.
   A scan can find problems and still exit with code 0. Read the report on standard output.
   If the command fails, stop and report the error.
3. Summarize the problems by category. Name the affected files and the checks that did not run.
   Explain which settings gspot can import and which files setup will replace.

If the user asked for a scan, stop after the report. Leave the project files unchanged.`;
export const EVALUATION_PROMPT = `Read ${CLI_REFERENCE.urls.setup}. Follow "Before you start" and "${EVALUATION_HEADING}". Show me the report. Leave my project files unchanged.`;
const SUPPORTED_CONFIGURATIONS = CONFIGURATION_GROUPS.filter(({ group }) => group !== 'general')
    .map(({ title, configurations }) => {
        const names = configurations.map((configuration) => configuration.title);
        return `- ${title}: ${new Intl.ListFormat('en', { type: 'conjunction' }).format(names)}.`;
    })
    .join('\n');
const LANGUAGE_PROGRAMS = CLI_REFERENCE.configurations
    .filter(({ group }) => group === 'language')
    .map(({ title, tools }) => ({
        title,
        programs: tools.filter(({ kind }) => kind === 'program').map(({ name }) => name),
    }))
    .filter(({ programs }) => programs.length > 0);
// A GitHub release download answers with a redirect to release-assets.githubusercontent.com, so a firewall that allows
// only the release hosts blocks it.
export const MISE_HOST_LIST = new Intl.ListFormat('en', { type: 'conjunction' }).format(
    [...CLI_REFERENCE.miseReleaseHosts, 'release-assets.githubusercontent.com'].map((host) => `\`${host}\``),
);
const OVERVIEW = `# Set up ${SITE_TITLE}

This guide covers \`${cliPackage.name}@${SITE_VERSION}\`. First check whether the project already uses gspot.
For a new setup, show the scan report and wait for approval before changing files, installing Git hooks, or committing.

If a command fails, report the command, exit code, and error. Remove credentials from any output you share.`;
const RELEASE_AGE_HEADING = 'If the package manager refuses the version';
// Each package manager names its refusal of a version younger than its minimum release age in its own words.
export const RELEASE_AGE_EXCLUSIONS = [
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
        label: 'pnpm',
        key: 'minimumReleaseAgeExclude',
        file: 'pnpm-workspace.yaml',
        refusal: 'ERR_PNPM_NO_MATURE_MATCHING_VERSION',
        lang: 'yaml',
        lines: ['minimumReleaseAgeExclude:', ...GSPOT_PACKAGES.map((name) => `  - '${name}'`)],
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

Check for these package manager messages.

${RELEASE_AGE_REFUSALS}

Wait until the version meets the project's minimum age. If the user approves an exception, add only the
gspot packages to the matching setting and retry the add command.

${RELEASE_AGE_SNIPPETS}`;
const SETUP = `## Set up gspot

After the scan, explain the two levels and ask the user which one to install.

- ${CLI_REFERENCE.levelSummaries.basic}
- ${CLI_REFERENCE.levelSummaries.all}

Recommend ${LEVEL_SUGGESTION}. The first scan uses \`basic\`.
If the user chooses \`all\`, repeat the scan with \`--level all\` and show the updated list of files that setup will replace.
Wait for approval of the level and the changes before you continue.

1. Run \`git status --short\`. If there are changes, stop and ask the user to commit or set aside their work.
   Setup deletes the tool configuration files it replaces. Each one needs an unchanged copy in \`HEAD\`.
2. Use the project's package manager. If the project has no \`package.json\`, use mise.
   In a pnpm workspace, insert \`--workspace-root\` after \`pnpm add\`.

${ADD_COMMANDS}

   In the steps below, replace \`gspot\` with the command for that package manager.
   Run \`gspot --version\` and check that it prints \`${SITE_VERSION}\`. If installation fails, see "${RELEASE_AGE_HEADING}".
3. Run \`gspot init --level <level>\`. Replace \`<level>\` with \`basic\` or \`all\`.
   The command writes \`gspot.toml\`, replaces tool configuration files, installs the tools, and enables Git hooks.
   It applies the changes without another prompt.

   If setup stops after writing \`gspot.toml\`, fix the reported problem and run \`gspot install\`.
   Run \`gspot doctor\` to verify the installation and hooks.
4. Check the scripts, hooks, and continuous integration jobs named in the report.
   Update commands that still call the old tools. After editing \`package.json\`, update the lockfile and run \`gspot install\`.
5. Stage only the setup files and review \`git diff --staged\`.
   Run \`gspot check --staged --only commit\`. Fix any problems in those files, stage the corrections, and repeat the check.
   Ask the user before adding an exception. Once the checks pass, commit with \`git commit -m "chore: set up gspot"\`.
6. Run \`gspot check\` for the full report. Run \`gspot check --only push\` to identify what blocks a push.
   Ask the user which remaining findings to fix before changing other files.
7. Report the commit, level, configurations, unresolved findings, and reasons for any exceptions.
   The user can review the commit with \`git show HEAD\`. Leave the push and [CI setup](${CLI_REFERENCE.urls.ci}) to the user.`;
const SUPPORT = `## Supported configurations

${SUPPORTED_CONFIGURATIONS}

For languages such as Go, Rust, and Java, gspot runs the checks that apply across languages.
These include the secret scan and the spell check.

### Tools by language

${LANGUAGE_PROGRAMS.map(({ title, programs }) => `- ${title}: ${programs.join(', ')}`).join('\n')}

If the project also uses oxlint or oxfmt, keep their commands and settings. gspot does not manage those tools.`;
export const SETUP_RUNBOOK = `${[OVERVIEW, BEFORE_YOU_START, EVALUATION, SETUP, RELEASE_AGE, SUPPORT, DOCUMENTATION].join('\n\n')}\n`;

// llms.txt
export const LLMS_OPENING = `# ${SITE_TITLE}

gspot checks the files in a Git project and writes rules for coding agents in \`AGENTS.md\`.
The links below open Markdown guides and references.

## Projects that use gspot

If the project contains \`gspot.toml\`, read \`AGENTS.md\` and the rules that apply to your task.
For a fresh clone, follow [Set up a clone](${CLI_REFERENCE.urls.install}#set-up-a-clone).
Use \`gspot explain <check>\` to look up a failed check.

## Projects without gspot

Read [setup.md](${CLI_REFERENCE.urls.setup}) before running a scan. Follow "Before you start" and "${EVALUATION_HEADING}".
If the user asked for a scan, show the report and stop.

If the user wants to install gspot, follow "Set up gspot". Wait for approval of the level and file changes.
Review the diff, commit only the setup files, and leave the push to the user.`;
// A page under the folder of one reference page, such as the page of one configuration, is listed by that page.
export const REFERENCE_INDEX = /\/index$/u;
