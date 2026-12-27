import { SITE_TITLE } from '#docs/config/site.ts';
import { CLI_REFERENCE } from '@gspothq/cli/reference';
import { SITE_VERSION } from '#docs/config/changelog.ts';
import cliPackage from '#cli-package' with { type: 'json' };
import { LEVEL_SUGGESTION } from '#docs/config/reference.ts';
import eslintPluginPackage from '#eslint-plugin-package' with { type: 'json' };

// setup runbook
const GSPOT_PACKAGES = [cliPackage.name, eslintPluginPackage.name];
const CLI_SPECIFIER = `${cliPackage.name}@${SITE_VERSION}`;
const ADD_COMMANDS = CLI_REFERENCE.setup
    .map(({ label, add, prerequisites }) =>
        [
            `   - ${label}:`,
            ...prerequisites.map(
                (command) => `first \`${command}\`, unless a mise file of the repository pins Node.js, then`,
            ),
            `\`${add}@${SITE_VERSION}\``,
        ].join(' '),
    )
    .join('\n');
const BEFORE_YOU_START = `## Before you start

Work at the Git root. Run \`git rev-parse --show-toplevel\` to find it. If \`gspot.toml\` already exists, follow
[Set up a clone](${CLI_REFERENCE.urls.install}#set-up-a-clone) instead of initializing the project again.

Use a project the user trusts. The scan can load project configs and installed tools. It downloads packages,
and tools installed by mise stay on the computer. Confirm that the user allows these downloads.

Check the runtime and package manager before the scan.

- Run \`node --version\`. Use Node.js ${CLI_REFERENCE.runtimeMinimums.node} or later.
- Check the project's package manager with \`--version\`. Use npm ${CLI_REFERENCE.packageManagerMinimums.npm},
  pnpm ${CLI_REFERENCE.packageManagerMinimums.pnpm} or Bun ${CLI_REFERENCE.packageManagerMinimums.bun} or later.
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

Scan a temporary copy of the committed and staged files. The scan leaves unstaged edits out.

1. Check that the project dependencies are installed. If any are missing, tell the user before installing them
   from the lockfile.
2. Run \`npx --yes ${CLI_SPECIFIER} scan\` or \`bun x ${CLI_SPECIFIER} scan\`. The first scan downloads tools.`;
const EVALUATION = `${EVALUATION_START}
   A successful scan exits with 0 even when it finds problems. Read the report on stdout.
   If the scan fails, read stderr and resolve the cause before continuing.
3. Show the user the findings by category, files to format, tool downloads and checks the scan skipped.
   Point out the settings that carry over and the files that setup deletes.
4. Ask the user to choose a level, then wait for the answer.
   - ${CLI_REFERENCE.levelSummaries.basic}
   - ${CLI_REFERENCE.levelSummaries.all}

   Recommend ${LEVEL_SUGGESTION}. A different level can change which tool configs setup replaces.

For a scan alone, stop here. Continue only when the user requests setup.`;
export const EVALUATION_PROMPT = `Read ${CLI_REFERENCE.urls.setup}. Follow "Before you start" and "${EVALUATION_HEADING}". Show me the report and stop before setup.`;
const LANGUAGE_CONFIGURATIONS = CLI_REFERENCE.configurations.filter(({ group }) => group === 'language');
const LANGUAGE_LIST = new Intl.ListFormat('en', { type: 'conjunction' }).format(
    LANGUAGE_CONFIGURATIONS.map(({ title }) => title),
);
const LANGUAGE_PROGRAMS = LANGUAGE_CONFIGURATIONS.map(({ title, tools }) => ({
    title,
    programs: tools.filter(({ kind }) => kind === 'program').map(({ name }) => name),
})).filter(({ programs }) => programs.length > 0);
// A GitHub release download answers with a redirect to release-assets.githubusercontent.com, so a firewall that allows
// only the release hosts blocks it.
export const MISE_HOST_LIST = new Intl.ListFormat('en', { type: 'conjunction' }).format(
    [...CLI_REFERENCE.miseReleaseHosts, 'release-assets.githubusercontent.com'].map((host) => `\`${host}\``),
);
const OVERVIEW = `# ${SITE_TITLE}

${cliPackage.description}

Use these instructions for ${cliPackage.name} ${SITE_VERSION}. The scan previews changes. Setup installs the tools,
replaces configs, enables Git hooks and creates a local commit. Review the report with the user before setup.

If a step fails, report the command, exit code and error. Remove any credentials from the output.`;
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

Check for these package manager messages.

${RELEASE_AGE_REFUSALS}

Wait until the version meets the project's minimum age. If the user approves an exception, add only the
gspot packages to the matching setting and retry the add command.

${RELEASE_AGE_SNIPPETS}`;
const START_COMMANDS = new Intl.ListFormat('en', { type: 'disjunction' }).format(
    CLI_REFERENCE.setup.map(({ start }) => `\`${start}\``),
);
const SETUP = `## Set up gspot

Follow "${EVALUATION_HEADING}" first. Use the level the user chose.

1. Run \`git status --short\`. If there are changes, ask the user to save their work first.
   Setup deletes the configs it replaces. Git needs an unchanged copy of each one at \`HEAD\`.
2. Add gspot ${SITE_VERSION} with the project's package manager. For a project without \`package.json\`, use mise.

${ADD_COMMANDS}

   In a pnpm workspace, insert \`--workspace-root\` after \`pnpm add\`.
   If the package is too new, see "${RELEASE_AGE_HEADING}".

   Replace \`gspot\` in later commands with the matching command prefix, ${START_COMMANDS}.
   Confirm that \`gspot --version\` prints \`${SITE_VERSION}\`.
3. Run \`gspot init --level <level>\`. It writes \`gspot.toml\` and generated files, removes the configs it replaces,
   installs the tools and turns on Git hooks. It applies the plan without another prompt.

   If setup stops after writing \`gspot.toml\`, fix the reported problem and run \`gspot install\`.
   Use \`gspot doctor\` to verify the installation and hooks. Report any remaining errors.
4. Review the files, scripts, hooks and CI steps in the setup report. Remove conflicting settings and update commands
   that call the old tools. After editing \`package.json\`, update the lockfile and run \`gspot install\`.
5. Review \`git status --short\` and stage only the setup files. Review \`git diff --staged\`.
   Run \`gspot check --staged --only commit\`. Fix the reported problems and stage the corrections.
   Ask the user before adding an exception. Commit with \`git commit -m "chore: set up gspot"\`.
6. Run \`gspot check\` to list remaining findings and \`gspot check --only push\` to see which ones block a push.
   Ask the user which to fix. Limit fixes to the approved files.
7. Show the commit, level, configurations, remaining findings and exceptions with their reasons.
   Tell the user how to review the diff with \`git show HEAD\`.
   Leave the push and [CI setup](${CLI_REFERENCE.urls.ci}) to the user.`;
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
export const LLMS_OPENING = `# ${SITE_TITLE}

> ${cliPackage.description}

## Scan a project

Read [setup.md](${CLI_REFERENCE.urls.setup}) before running commands. Review project access and downloads with the user.
Follow "${EVALUATION_HEADING}" to scan a copy and show the user the findings and files that setup replaces.
Stop before setup unless the user asks to continue.

## Set up a project

Wait for the user to choose a level. Follow "Set up gspot" to install the tools, replace old configs, review the diff
and commit the setup locally. Leave the push to the user.`;
// A page under the folder of one reference page, such as the page of one configuration, is listed by that page.
export const REFERENCE_INDEX = /\/index$/u;
