import { LIST_ARGUMENT } from '#cli/config/commands/lookup.ts';
import { FIX_FLAG, BASE_FLAG, HOOK_FLAG, ONLY_FLAG, STAGED_FLAG } from '#cli/config/engine.ts';

// arguments
export const CHECK_ARGUMENT = '[check]';
export const CONFIGURATIONS_ARGUMENT = '<configuration...>';
export const KEYS_ARGUMENT = '[items...]';
export const PATHS_ARGUMENT = '[paths...]';
export const RULE_ARGUMENT = '[rule]';
export const SETTING_ARGUMENT = '<setting>';
export const SUBJECT_ARGUMENT = '<subject>';
export const VALUES_ARGUMENT = '<values...>';

// options
export const BASE_OPTION = `${BASE_FLAG} <ref>` as const;
export const CONFIGURATIONS_OPTION = '--configurations <names>';
export const FROM_OPTION = '--from <file>';
export const HOOK_OPTION = `${HOOK_FLAG} <hook>` as const;
export const LEVEL_OPTION = '--level <level>';
export const ONLY_OPTION = `${ONLY_FLAG} <checks>` as const;
export const PATHS_OPTION = '--paths <path>';
export const REASON_OPTION = '--reason <text>';
export const RULE_OPTION = '--rule <rule>';
export const SCOPE_OPTION = '--scope <path>';
export const SKIP_OPTION = '--skip <checks>';

// command help
export const REMOVED_SETTINGS_NOTE =
    'Adding the configuration again uses its defaults. Restore previous settings from Git.';
const SCOPE_HELP = 'Give the folder path from the repository root, such as services/api';
const SETUP_OPTION_HELP = {
    [FROM_OPTION]: "Start from another repository's gspot.toml",
    [CONFIGURATIONS_OPTION]:
        'Select these configurations at the root. Include all detected configurations or use --from to record exclusions',
    [LEVEL_OPTION]: 'Choose basic or all. Without a template, the default is basic',
} as const;
export const COMMAND_HELP = {
    scan: {
        summary: 'Preview the checks on a copy of the project',
        group: 'Set up a repository:',
        description:
            'Run `gspot scan` before setup. It checks a copy of the last commit with your staged changes. It skips unstaged edits, fixes, tests, and builds. If the project already has `gspot.toml`, use `gspot check`.\n\nScan only a project you trust. The scan installs tools in the copy and can load project code, including Prettier settings and local versions of ESLint, Stylelint, and TypeScript. Package managers keep their download caches. Tools installed by mise stay on your computer.\n\nThe report lists the changes `gspot init` plans to make, the checks that ran, and their findings. Use --json to see every finding. Use the same --from, --configurations, and --level options you plan to use during setup.',
        arguments: {},
        options: {
            ...SETUP_OPTION_HELP,
            '--json': 'Print the report as JSON, with every finding',
        },
        exitCodes: [
            ['0', 'The report was printed, with or without findings.'],
            ['2', 'The scan failed to run.'],
            ['129, 130, 143', 'The scan stopped because of SIGHUP, Ctrl-C, or SIGTERM.'],
        ],
        example: 'gspot scan',
    },
    init: {
        summary: 'Set up gspot in a project for the first time',
        group: 'Set up a repository:',
        description:
            "Run `gspot scan` first and review the files that setup will replace. Commit your work before you run `gspot init`. Setup deletes the old configuration files without a second prompt. Each file needs an unchanged copy in `HEAD`.\n\ngspot detects the configurations your project needs and writes `gspot.toml`. It installs the tools, writes their settings and the rules for coding agents, and enables Git hooks. Setup runs no checks. Run `gspot check` to see the results.\n\nUse --from to start with another project's `gspot.toml`. The report lists the settings gspot leaves out. To run gspot in continuous integration, add it to your pipeline or generate a workflow with `gspot set ci.enabled true`.",
        arguments: {},
        options: {
            ...SETUP_OPTION_HELP,
        },
        exitCodes: [
            ['0', 'The plan was written, and the tools are installed.'],
            ['1', 'The plan was written, and a tool is still missing. The output names it and the reason.'],
            ['2', 'An argument is invalid, or `gspot init` failed.'],
            ['129, 130, 143', 'Installation stopped because of SIGHUP, Ctrl-C, or SIGTERM. The written files stay.'],
        ],
        example: 'gspot init --level all',
    },
    install: {
        summary: 'Install the tools and hooks in this clone',
        group: 'Set up a repository:',
        description:
            'Install the project dependencies with your package manager first. Run `gspot install` to regenerate the tool settings, agent rules, Git hooks, and any enabled CI workflow. The command leaves `gspot.toml` unchanged.\n\ngspot installs npm tools in `.gspot/node_modules` and Python tools in `.gspot/.venv` using the lockfiles in `.gspot/`. It installs other tools through `.gspot/mise.toml`. Without mise, the report lists the tools you need to install yourself.\n\nCommit the lockfiles that gspot creates or updates. The minimum release age applies to npm and PyPI packages. It does not delay separate binary downloads.\n\ngspot sets `core.hooksPath` to `.gspot/hooks` or removes that setting when `hooks.enabled` is false. If another program manages the hooks, the report shows the command to add to each hook. When everything is current, the command prints `No change`.',
        arguments: {},
        options: {},
        exitCodes: [
            ['0', 'The tools are installed.'],
            ['1', 'A tool is still missing or still fails after the install. The output names it and the reason.'],
            ['2', '`gspot.toml` is invalid or installation failed. The error identifies the failed step.'],
            ['129, 130, 143', 'Installation stopped because of SIGHUP, Ctrl-C, or SIGTERM.'],
        ],
        example: 'gspot install',
    },
    check: {
        summary: 'Run checks and report findings',
        group: 'Run the checks:',
        description:
            'By default, gspot runs the commit and push checks on the working tree. Each finding includes a file and a message. When the tool supplies a line number or rule, the report includes those too.\n\nThe `commit-msg` hook checks commit messages. To run a manual check, name it with --only. Run `gspot explain <check>` to see when a check runs.',
        arguments: {
            [PATHS_ARGUMENT]:
                'Files or folders to check, relative to the current folder (default: the whole repository)',
        },
        options: {
            [ONLY_OPTION]:
                'Name checks to run even if your level excludes them. Separate names with commas or repeat the option. Use commit or push alone to run that stage at your current level',
            [SKIP_OPTION]: 'Skip the named checks. Separate names with commas or repeat the option',
            [STAGED_FLAG]: 'Check the files as you staged them. The pre-commit hook adds --only commit',
            [BASE_OPTION]: 'Check the files changed since this branch, tag, or commit',
            [FIX_FLAG]: 'Run the fixers, then run the checks on the fixed files',
            [HOOK_OPTION]:
                'Check what Git passes to this hook. The commit-msg hook passes the commit message file after --, and the pre-push hook passes its remote after -- and the pushed refs on standard input',
            '--verbose': 'Show passed and skipped checks, commands, and exceptions',
        },
        exitCodes: [
            ['0', 'Every check that ran passed.'],
            ['1', 'Findings remain.'],
            ['2', 'A check could not run, a fixer failed, or an argument is not valid.'],
            ['129, 130, 143', 'The run stopped because of SIGHUP, Ctrl-C, or SIGTERM.'],
        ],
        example: 'gspot check --staged',
    },
    add: {
        summary: 'Enable configurations and their checks',
        group: 'Change gspot.toml:',
        description:
            'Add the selected configurations to `gspot.toml` and regenerate the affected files. gspot also enables any configurations they require. Only the names you specify appear in `gspot.toml`.\n\nRun `gspot check --only gspot/detected-configurations` to see which configurations the project needs. The report gives a `gspot add` command for each scope. Run `gspot install` to install any new tools.',
        arguments: {
            [CONFIGURATIONS_ARGUMENT]: 'Configuration names, such as pytest. Run `gspot list` to see them',
        },
        options: {
            [SCOPE_OPTION]: SCOPE_HELP,
        },
        exitCodes: [
            ['0', 'The configurations were added, or they were already selected.'],
            ['2', 'An argument is invalid, or `gspot add` failed.'],
        ],
        example: 'gspot add pytest --scope services/api',
    },
    remove: {
        summary: 'Turn off checks for the selected configurations and record why',
        group: 'Change gspot.toml:',
        description: `Remove configurations and regenerate the affected files. gspot records your reason in gspot.toml and stops suggesting those configurations. ${REMOVED_SETTINGS_NOTE}\n\nFirst remove any configurations that depend on this one. When no scope uses a configuration, gspot removes its settings and exceptions.`,
        arguments: {
            [CONFIGURATIONS_ARGUMENT]: 'Use configuration names from `gspot list`',
        },
        options: {
            [SCOPE_OPTION]: SCOPE_HELP,
            [REASON_OPTION]: 'Explain why you are removing these configurations. A reason is required',
        },
        exitCodes: [
            ['0', 'The configurations were removed, or none of them was selected.'],
            ['2', 'An argument is invalid, or `gspot remove` failed.'],
        ],
        example: 'gspot remove nextjs --scope apps/web --reason "The site is a static export."',
    },
    set: {
        summary: 'Change a setting and regenerate the affected files',
        group: 'Change gspot.toml:',
        description:
            'gspot checks the value before writing it to `gspot.toml`. It then regenerates the files that use the setting.\n\nTo replace a list, supply every item you want to keep. To remove individual items, run `gspot unset <setting> <items...>`. For a table such as `tools.eslint.rules`, pass one TOML inline table with the keys to add or update. For `spelling.allowed_words`, pass the words and one --reason.\n\nUse `gspot ignore <check> --reason "<why>"` to add an exception. Write other records such as `[[command_check]]` directly in `gspot.toml`, then run `gspot install`.',
        arguments: {
            [SETTING_ARGUMENT]:
                'The setting name, such as limits.max_file_lines. Run `gspot list settings` to see them',
            [VALUES_ARGUMENT]: 'Supply the new value, every item of a list, or the table keys to add',
        },
        options: {
            [REASON_OPTION]: 'Explain the change. A value that weakens the default needs a reason',
            [SCOPE_OPTION]: SCOPE_HELP,
        },
        exitCodes: [
            ['0', 'The setting was written, or it already had this value.'],
            ['2', 'The setting or its value is invalid, or `gspot set` failed.'],
        ],
        example: 'gspot set level all',
    },
    unset: {
        summary: 'Restore an inherited setting or its default',
        group: 'Change gspot.toml:',
        description:
            'Remove the setting from `gspot.toml` and regenerate the affected files. The scope then uses the root value or the default.\n\nTo keep the rest of a list or table, specify only the items or keys to remove.',
        arguments: {
            [SETTING_ARGUMENT]: 'Name the setting, such as naming.banned_words',
            [KEYS_ARGUMENT]: 'Name the list items or table keys to remove. Omit them to remove the whole setting',
        },
        options: {
            [SCOPE_OPTION]: SCOPE_HELP,
        },
        exitCodes: [
            ['0', 'The value was removed, or there was no value to remove.'],
            ['2', 'The setting is invalid, or `gspot unset` failed.'],
        ],
        example: 'gspot unset level',
    },
    ignore: {
        summary: 'Record an exception for a check, rule, or path',
        group: 'Change gspot.toml:',
        description:
            'Ignore a check or one of its rules throughout the project or on selected paths. If you give paths without a check name, only the secret scans still read those paths.\n\ngspot records the exception and its reason in `gspot.toml`, then regenerates the affected files. Each report counts the exceptions. Run `gspot check --verbose` to see each one and its reason.',
        arguments: {
            [CHECK_ARGUMENT]:
                'Name a check such as python/ruff. Omit it with --paths to skip all checks except secret scans for the selected files',
        },
        options: {
            [REASON_OPTION]: 'Explain why the exception is necessary. A reason is required',
            [RULE_OPTION]: 'Ignore only this lint rule, or the finding with this fingerprint',
            [PATHS_OPTION]:
                'Limit the exception to a path or glob relative to the current folder. Repeat for more paths',
        },
        exitCodes: [
            ['0', 'The exception is in place.'],
            ['2', 'An argument is invalid, or `gspot ignore` failed.'],
        ],
        example:
            'gspot ignore javascript/eslint --rule no-console --paths "scripts/**" \\\n    --reason "Scripts print their results."',
    },
    unignore: {
        summary: 'Remove an exception and restore the check',
        group: 'Change gspot.toml:',
        description:
            'Remove exceptions for a check from `gspot.toml` and regenerate the affected files.\n\nUse --rule to remove exceptions for a single rule. Use --paths to remove selected paths from an exception. An exception without paths covers every file. If you pass --paths for that exception, gspot leaves it unchanged and explains why.',
        arguments: {
            [CHECK_ARGUMENT]:
                'Name a check such as python/ruff. Omit it with --paths to update exceptions that have no check name',
        },
        options: {
            [RULE_OPTION]: 'Remove exceptions for this lint rule only',
            [PATHS_OPTION]:
                'Remove a path or glob relative to the current folder from the exception. Repeat for more paths',
        },
        exitCodes: [
            ['0', 'gspot updated the matching exceptions or found no match.'],
            ['2', 'An argument is invalid, or `gspot unignore` failed.'],
        ],
        example: 'gspot unignore javascript/eslint --rule no-console',
    },
    list: {
        summary: 'List configurations or settings',
        group: 'Look up:',
        description:
            'Run `gspot list` to see the available configurations, which ones are enabled, and the status of each check in each scope. Run `gspot list settings` to see each setting, its value, and where that value comes from.',
        arguments: {
            [LIST_ARGUMENT]: 'What to list',
        },
        options: {},
        exitCodes: [
            ['0', 'The list was printed.'],
            ['2', '`gspot.toml` is invalid or `gspot list` failed.'],
        ],
        example: 'gspot list settings',
    },
    explain: {
        summary: 'Explain a check, lint rule, configuration, setting, or file',
        group: 'Look up:',
        description:
            'Look up a check, rule, configuration, setting or file. For a lint rule, add --verbose to include the full explanation when the tool supplies one.',
        arguments: {
            [SUBJECT_ARGUMENT]:
                'A check (python/ruff), a configuration (python), a setting (limits.max_file_lines), or a file (./src/app.ts)',
            [RULE_ARGUMENT]: 'A lint rule of the named check, such as E501 for python/ruff',
        },
        options: {},
        exitCodes: [
            ['0', 'The explanation was printed.'],
            [
                '2',
                'gspot knows no subject with this name, a ./ path is not a repository file, or gspot.toml is not valid.',
            ],
        ],
        example: 'gspot explain python/ruff F401 --verbose',
    },
    doctor: {
        summary: 'Check the installation and explain how to fix problems',
        group: 'Look up:',
        description:
            'gspot checks the installed tools, project environments, generated files, Git hooks, and CLI version. For each problem, the report gives you a command to run or a setting to change.',
        arguments: {},
        options: {},
        exitCodes: [
            ['0', 'gspot found no problems.'],
            [
                '1',
                'A tool, project environment or hook needs attention, generated files are stale or the pinned version differs.',
            ],
            ['2', '`gspot doctor` failed to finish.'],
        ],
        example: 'gspot doctor',
    },
} as const;

// text marks
export const CODE_MARK = '`';
