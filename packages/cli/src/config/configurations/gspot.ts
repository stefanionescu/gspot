import type { RuleExplanation, RuleExplanations } from '#cli/types/tools.ts';

import {
    BASE_RULES,
    NODE_RULES,
    JAVASCRIPT_RULES,
    ENVIRONMENT_RULES,
    PACKAGE_JSON_RULES,
    IMPORT_LAYOUT_RULES,
} from '#cli/config/configurations/javascript/rules.ts';

// check rules
export const GSPOT_RULES = {
    unmatchedPath: 'unmatched-path',
    emptyImportRule: 'empty-import-rule',
    unselectedCheck: 'unselected-check',
    conflictingConfig: 'conflicting-config',
    detectedConfiguration: 'detected-configuration',
    lintCommand: 'lint-command',
} as const;
export const WEAKENING_RULES = {
    configuration: 'configuration',
    hooks: 'hooks',
    ignore: 'ignore',
    importRule: 'import-rule',
    level: 'level',
    ruleFiles: 'rule-files',
    ruleOptions: 'rule-options',
    setting: 'setting',
} as const;

// conflicting-configs check
export const CONFLICTING_CONFIG_EXPLANATIONS = {
    [GSPOT_RULES.conflictingConfig]: {
        description:
            'The repository holds no tool config of its own for a tool that gspot writes a generated config file for.',
        why: 'The tool reads only the settings that gspot writes, so the other file misleads readers.',
        fix: 'Carry each rule that you still need into `gspot.toml`, then delete the file or section.',
        example: '`.commitlintrc.json` while gspot runs commitlint reports `conflicting-config`.',
    },
    [GSPOT_RULES.lintCommand]: {
        description: 'No script, hook, CI step, or dependency of the repository runs a tool that gspot replaces.',
        why: 'That command runs the tool with other settings than `gspot check`, so the two can disagree.',
        fix: 'Run `gspot check` in its place, or delete the line.',
        example: 'A `lint` script in `package.json` that runs `eslint .` reports `lint-command`.',
    },
} as const satisfies RuleExplanations;

// generated-files check
const REWRITE_HELP = 'Run gspot check --fix or gspot install.';
export const GENERATED_FILE_FINDINGS = {
    changed: { message: 'This generated file is out of date.', help: REWRITE_HELP },
    absent: { message: 'This generated file is absent.', help: REWRITE_HELP },
    stray: {
        message: 'gspot wrote this file, and no selected configuration writes it now.',
        help: 'Run gspot check --fix or gspot install to delete it.',
    },
} as const;
export const GENERATED_FILE_EXPLANATIONS = {
    changed: {
        description: 'Each generated file holds what the settings generate.',
        why: 'An edited file runs its tool with settings that `gspot.toml` does not hold.',
        fix: GENERATED_FILE_FINDINGS.changed.help,
        example: 'An `.editorconfig` edited by hand reports `changed`.',
    },
    absent: {
        description: 'Each file that the settings generate exists.',
        why: 'A tool without its generated config file runs with its own defaults.',
        fix: GENERATED_FILE_FINDINGS.absent.help,
        example: 'A deleted `.editorconfig` reports `absent`.',
    },
    stray: {
        description: 'Each file that gspot wrote belongs to a selected configuration.',
        why: 'A file of a configuration that is no longer selected still sets up its tool.',
        fix: GENERATED_FILE_FINDINGS.stray.help,
        example: 'A generated file of a configuration that `gspot remove` took out reports `stray`.',
    },
} as const satisfies Readonly<Record<keyof typeof GENERATED_FILE_FINDINGS, RuleExplanation>>;

// ignores
export const EVERY_CHECK = 'every check but the secret scans';

// suppressions check
// The help of the check tells the user to add a reason, which a tool with no accepted suppression never takes.
export const FORBIDDEN_SUPPRESSION_HELP =
    'Remove the suppression and fix the finding. gspot accepts no suppression comment of this tool, with or without a reason.';
export const REASON_ABOVE = /^(?:\/\/|\/\*|#|--|<!--)\s*reason:\s*(?<reason>\S.*)$/u;
export const SETTINGS_REASON = /\breason\s*=\s*"(?<reason>(?:[^"\\]|\\.)*)"/gu;
export const SUPPRESSION_KIND_MESSAGES = {
    all: 'This comment turns off every rule, including the size limits. Name the rules and give a reason.',
    limit: 'Split the code by its steps, or ask the user to raise the limit in gspot.toml.',
} as const;

// unmatched-paths check
export const BRACKET_HELP = String.raw` If a folder name holds ( ) [ ], escape each with a backslash in a TOML literal string, such as 'app/\(legal\)/**'.`;
export const UNESCAPED_BRACKET = /(?<!\\)[()[\]]/u;
export const UNMATCHED_PATH_EXPLANATIONS = {
    [GSPOT_RULES.unmatchedPath]: {
        description:
            'Each path pattern in `gspot.toml` matches a tracked file or folder. A path of an `[[import_rule]]` record matches a tracked file, because a rule owns only files.',
        why: 'An ignore or a path setting that matches nothing misleads the next reader.',
        fix: 'Remove the pattern, or correct it so that it matches a tracked file.',
        example: 'An `[[ignore]]` record with `paths = ["nowhere/**"]` reports `unmatched-path`.',
    },
    [GSPOT_RULES.emptyImportRule]: {
        description:
            'Each `[[import_rule]]` record owns a tracked file. A file belongs to the first rule whose paths match it, so a rule below wider rules can own none.',
        why: 'A rule that owns no file checks no import, and its `can_import` misleads the next reader.',
        fix: 'When each rule above that owns a file that this rule matches also owns a file that this rule does not match, move this rule above them. Otherwise delete it, which needs no reason.',
        example:
            'A rule `api` with `paths = ["src/api/**"]` below a rule `app` with `paths = ["src/**"]` reports `empty-import-rule`.',
    },
    [GSPOT_RULES.unselectedCheck]: {
        description: 'Each `[[ignore]]` record names a check whose configuration a scope selects, or no check.',
        why: 'An ignore of a check that never runs hides nothing and misleads the next reader.',
        fix: "Remove the record with `gspot unignore '<check>'`, or select the configuration of the check with `gspot add`.",
        example: 'An ignore of `python/ruff` while no scope selects `python` reports `unselected-check`.',
    },
} as const satisfies RuleExplanations;

// weakenings check
// Only these tables hold ESLint options that apply in every scope. gspot computes the others from the settings.
export const SHIPPED_ESLINT_RULES: Readonly<Record<string, unknown>> = {
    ...BASE_RULES,
    ...JAVASCRIPT_RULES,
    ...IMPORT_LAYOUT_RULES,
    ...NODE_RULES,
    ...PACKAGE_JSON_RULES,
    ...ENVIRONMENT_RULES,
};
export const WEAKENING_ADDED_FILE_NOTE = 'The revision {revision} has no gspot.toml to compare with.';
export const WEAKENING_TARGETS = {
    [WEAKENING_RULES.importRule]: /^import-rule:[^:\s]+(?:->\S+|:removed|:path:\S+|:boundary:\S+)$/u,
    [WEAKENING_RULES.setting]: /^setting:\S[^\s:]*:\S+->\S+$/u,
} as const;
export const WEAKENING_FIXES = {
    [WEAKENING_RULES.configuration]: 'Run `gspot remove <configuration> --reason "<why>"`, or select it again.',
    [WEAKENING_RULES.importRule]: 'Restore the old import rule or use the exact change ID in the finding.',
    [WEAKENING_RULES.ruleOptions]:
        'Repeat each shipped key with its shipped value in the options, or run `gspot ignore gspot/weakenings --rule rule-options --reason "<why>"`.',
    [WEAKENING_RULES.setting]:
        'Run `gspot set <key> <value> --reason "<why>"`, or restore the value of the base revision.',
} as const;
export const WEAKENING_EXPLANATIONS = {
    [WEAKENING_RULES.configuration]: {
        description: 'A selected configuration goes away against the base revision.',
        why: 'The checks of the configuration stop running.',
        fix: WEAKENING_FIXES[WEAKENING_RULES.configuration],
        example: 'Deleting `"python"` from `configurations` reports `configuration`.',
    },
    [WEAKENING_RULES.hooks]: {
        description: '`hooks.enabled` turns off against the base revision.',
        why: 'Without the hooks, the checks run only when someone asks for them.',
        fix: 'Set `hooks.enabled` back to true.',
        example: '`enabled = false` under `[hooks]` reports `hooks`.',
    },
    [WEAKENING_RULES.importRule]: {
        description:
            'No `[[import_rule]]` record that owns a file goes away, no record gains a path or may import more rules than at the base revision, and `javascript.import_boundaries` loses no entry.',
        why: 'A wider import rule lets code import files that the base revision keeps apart.',
        fix: WEAKENING_FIXES[WEAKENING_RULES.importRule],
        example: 'Adding `"store"` to the `can_import` of an `[[import_rule]]` reports `import-rule`.',
    },
    [WEAKENING_RULES.level]: {
        description: '`level` drops against the base revision.',
        why: 'A lower level turns off every check that runs only at the higher one.',
        fix: 'Set `level` back.',
        example: '`level = "basic"` where the base has `level = "all"` reports `level`.',
    },
    [WEAKENING_RULES.ruleFiles]: {
        description: '`rule_files` turns off the rule files, or leaves more of them out, against the base revision.',
        why: 'An agent follows only the rules it can read.',
        fix: 'Set `rule_files.enabled` back to true, or remove the entry from `rule_files.exclude`.',
        example: '`enabled = false` under `[rule_files]` reports `rule-files`.',
    },
    [WEAKENING_RULES.ruleOptions]: {
        description:
            'New or changed options in `tools.eslint.rules` repeat each key of the options that gspot ships for the rule, with its shipped value.',
        why: 'The options of `gspot.toml` replace the shipped options, so a key that they leave out falls back to the default of the rule.',
        fix: WEAKENING_FIXES[WEAKENING_RULES.ruleOptions],
        example:
            '`"unicorn/consistent-boolean-name" = [{ checkFunctions = "never" }]` leaves out `prefixes` and reports `rule-options`.',
    },
    [WEAKENING_RULES.setting]: {
        description: 'A setting moves to a weaker value against the base revision, such as a higher limit.',
        why: 'A weaker value lets findings through that the base revision reports.',
        fix: WEAKENING_FIXES[WEAKENING_RULES.setting],
        example: '`max_file_lines = 400` where the base has the default of 300 reports `setting`.',
    },
} as const satisfies RuleExplanations;
export const WEAKENING_LOCAL_NOTE =
    'gspot.toml matches HEAD. To check the last commit, run gspot check --only gspot/weakenings --base HEAD^ --verbose.';
export const WEAKENING_UNCHANGED_NOTE = 'gspot.toml matches HEAD.';
