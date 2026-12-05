import { GSPOT_FOLDER } from '#cli/config/system.ts';
import type { CheckStatus } from '#cli/types/engine.ts';
import { INSTALL_HELP } from '#cli/config/tools/programs.ts';
import { SETTINGS_FILE } from '#cli/config/repository/files.ts';
import type { CHECK_HOOKS } from '#cli/config/tools/installers.ts';
import { BASE_FLAG, STAGED_FLAG, INCOMPLETE_STATUSES } from '#cli/config/engine.ts';

// check annotations
export const ANNOTATION_ESCAPES: Readonly<Record<string, string>> = {
    '%': '%25',
    '\r': '%0D',
    '\n': '%0A',
    ':': '%3A',
    ',': '%2C',
};
export const ANNOTATION_MESSAGE_CHARACTERS = /[%\r\n]/gu;
export const ANNOTATION_PROPERTY_CHARACTERS = /[%\r\n:,]/gu;
export const GITHUB_ACTIONS_VARIABLE = 'GITHUB_ACTIONS';
export const GITHUB_ANNOTATION_LIMIT = 10;

// check command
export const CHECK_INPUT_HOOKS = ['pre-push', 'commit-msg'] as const satisfies ReadonlyArray<
    (typeof CHECK_HOOKS)[number]
>;
export const CHECK_LIST_SYNTAX = ' To name two checks, write --only a,b.';
export const CHECK_STAGES = ['commit', 'push'] as const;
export const CHECK_STOPPED_MESSAGE = 'Check stopped before every check finished.';
export const COMMIT_FILE_MESSAGE = '--hook commit-msg needs one commit message file after --.';
export const EMPTY_CHECKS_MESSAGE = 'Name a check, such as python/ruff.';
export const GIT_STAGED_SETTINGS_ARGUMENTS = ['show', `:${SETTINGS_FILE}`] as const;
export const HOOK_REFUSAL_REASONS = {
    'pre-push': 'it checks the pushed commits',
    'commit-msg': 'it checks the commit message',
} as const;
export const MISSING_HOOKS_MESSAGE = 'The Git hooks are not installed in this clone. Run gspot install.';
export const PUSH_STDIN_MESSAGE =
    '--hook pre-push reads the lines that Git writes to standard input. Run it from the pre-push hook.';
export const STAGED_BASE_MESSAGE = `${BASE_FLAG} cannot run with ${STAGED_FLAG}. Choose one file selection.`;
export const STAGED_FIX_MESSAGE = `--fix cannot run with ${STAGED_FLAG}: fixers change the working tree, not the staged files. Run gspot check --fix, then stage them with git add -p.`;

// check fixes
export const FIXER_ERROR_PREFIX = /^(?:[\w.]*(?:Error|error))(?: \[[^\]]+\])?:\s*/u;
export const UNCHANGED_FIX_MESSAGE = 'No fixer changed anything.';

// check report
export const CANCELED_RUN_MESSAGE = 'A signal stopped the run.';
export const CHECK_STATUS_COLORS = {
    passed: 'green',
    failed: 'red',
    missing: 'red',
    error: 'red',
    canceled: 'yellow',
    skipped: 'yellow',
} as const;
export const FINDINGS_SHOWN = 200;
export const FIX_LABEL = 'fix:';
export const FIX_SENTENCE = /^Run the fix: command that the report prints[^.,;]*(?:\.|, then |; )\s*/u;
export const HELP_LABEL = 'help:';
export const INSTALL_REMINDER = ' (run gspot install)';
export const NOTE_LABEL = 'note:';
export const NOTE_STATUSES = new Set<CheckStatus>([...INCOMPLETE_STATUSES, 'skipped']);
export const RERUN_LABEL = 'rerun:';
export const SENTENCE_END = /\.(?= |$)/u;
export const STANDARD_INSTALL_HELP = ` ${INSTALL_HELP}`;
export const STATUS_LABEL_WIDTH = 7;
export const SUMMARY_STATUSES: readonly CheckStatus[] = ['failed', 'error', 'canceled', 'missing', 'passed', 'skipped'];

// pre-push
export const EMPTY_PUSH_MESSAGE = 'The push sends no commits to check.\n';
export const NO_PENDING_REFS = 'none; see canceled checks above';

// staged check
export const NOTHING_STAGED_MESSAGE = 'Nothing is staged.';
export const STAGE_SETUP_MESSAGE = `Stage ${SETTINGS_FILE} and ${GSPOT_FOLDER}/.`;
export const UNSTAGED_STATE = 'not staged';
export const UNSTAGED_TOOLS_NOTE = `changes that are not staged, so the installed tools are not the tools of the staged settings. ${STAGE_SETUP_MESSAGE}`;
