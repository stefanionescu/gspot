import type { CiProvider } from '#cli/types/repository.ts';

// doctor
export const CI_FILE_SUFFIXES = {
    github: '',
    gitlab: ' (include from .gitlab-ci.yml)',
} as const satisfies Record<CiProvider, string>;
export const CI_OFF_NOTES = {
    github: 'off; call gspot from your pipeline, or gspot set ci.enabled true writes one',
    gitlab: 'off; call gspot from your pipeline, or gspot set ci.enabled true and gspot set ci.provider gitlab write one',
} as const satisfies Record<CiProvider, string>;
export const INSTALL_TOOLS_MESSAGE = 'Run gspot install to install the missing or outdated tools.';
export const LABEL_WIDTH = 9;
export const NO_CI_TEXT = 'none';
export const TOOL_STATE_COLORS = {
    ok: 'green',
    error: 'red',
    missing: 'red',
    outdated: 'red',
    newer: 'red',
    system: 'dim',
} as const;
export const VERSION_GAP = 4;

// explain check
export const ALL_PATHS_TEXT = 'everywhere';
export const IGNORE_PATHS_LABEL = 'Ignore it for some paths';
export const IGNORE_REASON_LINE = 'Ignore it only with a reason your team accepts.';
export const IGNORE_RULE_LABEL = 'Ignore one of its lint rules';
export const LINT_RULE_LABELS = [
    ['description', 'What it looks for'],
    ['why', 'Why'],
    ['fix', 'What to do'],
    ['example', 'Example'],
] as const;
export const REPOSITORY_COMMAND = 'repository command';
export const REPOSITORY_IGNORES_HEADING = 'Ignored in this repository:';
export const RUN_IN_COPY_MESSAGE = 'Runs on a copy of the selected files in a temporary folder.';
export const SELECTED_YES_MESSAGE = 'Selected in this repository: yes';

// explain configuration
export const DETECTED_BY = 'Detected by';
export const ESLINT_FILES_MESSAGE = 'the file types of the selected ESLint plugins';
export const EXCLUSIONS_LABEL = 'Exclusions';
export const FILES_LABEL = 'Files';
export const LANGUAGE_FILES_MESSAGE = 'every file a language configuration selects';
export const PRETTIER_FILES_MESSAGE = 'the file types of the selected Prettier plugins';
export const REPOSITORY_PLACE = 'in this repository';
export const REQUIRES_LABEL = 'Requires';
export const RULE_FILES_LABEL = 'Rule files';
export const SETTINGS_LABEL = 'Settings';
export const TEST_FILES_MESSAGE = 'the files that test_files names';
export const TOOL_PINS = 'Tools it pins';

// explain path
export const BINARY_ELIGIBLE_MESSAGE = 'binary: eligible for secrets and size checks';
export const CHECKS_HEADING = 'Checks:';
export const COVERING_IGNORES = ['An ignore in gspot.toml covers', 'Ignores in gspot.toml cover'] as const;
export const GENERATED_ELIGIBLE_MESSAGE = 'generated: eligible for secret checks and checks for stale generated files';
export const IGNORES_HEADING = 'Ignores:';
export const MARK_GENERATED_MESSAGE =
    'Mark generated or copied files linguist-generated or linguist-vendored in .gitattributes, or run gspot add <configuration>.';
export const MISSING_SETTINGS_MESSAGE =
    'This repository has no gspot.toml, so gspot cannot explain a file. Run gspot init.';
export const UNCHECKED_CAUSE = 'no selected check reads this file';
export const VENDORED_ELIGIBLE_MESSAGE = 'vendored: eligible for secrets, license, and security checks';

// explain setting
export const REASON_HELP =
    'If you set this value, give a reason: write it as { value = ..., reason = "..." }, or run gspot set with --reason.';
export const REASON_OPTION_TEXT = ' [--reason "<why>"]';
export const REQUIRED_REASON_TEXT = ' --reason "<why>"';
export const SHIPPED_VALUES_LINE = 'No gspot.toml here: these are the shipped values';

// list
export const AVAILABLE_HEADING = 'available';
export const KEY_GAP = 2;
export const LIST_KINDS = ['configurations', 'settings'] as const;
export const LIST_ARGUMENT = `[${LIST_KINDS.join('|')}]`;
export const NOT_SET = 'not set';
export const REASON_CONDITIONS = {
    adding: 'you add items',
    disabling: 'you clear the list',
    lowering: 'you lower it',
    raising: 'you raise it',
} as const;
export const REASON_HEADER = 'needs a reason when';
export const REMOVED_HEADING = 'removed';
export const SCOPES_NAMED = 3;
export const SELECTED_HEADING = 'selected';
export const VALUE_WIDTH = 28;
