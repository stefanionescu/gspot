import type { CheckOutput } from '#cli/types/manifests.ts';
import type { RuleExplanation } from '#cli/types/tools.ts';
import { COPIES_FOLDER } from '#cli/config/repository/git.ts';
import { STAGES, GSPOT_PATHS } from '#cli/config/manifests.ts';
import { REGEXP_SYNTAX_CHARACTERS } from '#cli/config/system.ts';
import type { CheckResult, CheckStatus } from '#cli/types/engine.ts';
import { SETTINGS_FILE, SETTING_PLACEHOLDER } from '#cli/config/repository/files.ts';
import { PACKAGE_JSON, TSCONFIG_FILE, PYPROJECT_TOML } from '#cli/config/parsers/projects.ts';

// check descriptions
// A tool that runs with one of these arguments reads no suppression comment.
export const COMMENT_BLIND_ARGUMENTS: ReadonlySet<string> = new Set(['--no-inline-config', 'format']);

// check flags
export const BASE_FLAG = '--base';
export const FIX_FLAG = '--fix';
export const HOOK_FLAG = '--hook';
export const ONLY_FLAG = '--only';
export const STAGED_FLAG = '--staged';

// check needs
export const CANCELED_CHECK_NOTE = 'The check was canceled.';
export const DOCKER_DAEMON_NOTE = 'Start Docker, then run the check again.';
export const DOCKER_MISSING_MESSAGE = 'Docker is not installed. Install Docker to run this check.';
export const DOCKER_TOOL = 'docker';

// check plan
export const COMPARED_CONTENTS = ['working-tree', 'index', 'commit'] as const;
export const CONFIG_BOUND_RUNNERS = new Set(['vitest', 'jest']);
export const COVERAGE_DIMENSIONS = [
    'min_line_percent',
    'min_branch_percent',
    'min_function_percent',
    'min_statement_percent',
] as const;
export const IGNORED_PATHS_MESSAGE = 'Every selected path is ignored in gspot.toml.';
export const LOCAL_RULES_SETTING = 'security.semgrep_rules';
export const LOCAL_RULE_EXTENSION = '.yml';
export const SKIP_CAUSES = ['level', 'system', 'replaced', 'setting', 'condition', 'ignore'] as const;
export const STAGE_FILTERS = [...STAGES, 'all'] as const;

// check results
export const CHECK_STATUSES = ['passed', 'failed', 'missing', 'skipped', 'error', 'canceled'] as const;
export const FAILED_STATUSES = new Set<CheckStatus>(['failed', 'error']);
export const GSPOT_CHECK_PREFIX = 'gspot/';
export const INCOMPLETE_STATUSES = new Set<CheckStatus>(['missing', 'error', 'canceled']);
export const PASSED_RESULT: Pick<CheckResult, 'status' | 'fileCount' | 'duration' | 'findings'> = {
    status: 'passed',
    fileCount: 0,
    duration: 0,
    findings: [],
};
export const RAN_STATUSES = new Set<CheckStatus>(['passed', 'failed']);
export const REPORTED_SKIP_CAUSES = [...SKIP_CAUSES, 'no-files'] as const;
export const SHORT_HASH_LENGTH = 7;

// command batches
export const BATCH_FILE = /\.(?:bat|cmd)$/iu;
export const TOOL_ARGUMENTS_MESSAGE = 'Tool arguments exceed the command limit. Shorten the tool arguments.';
export const UNIX_COMMAND_LIMIT = 100_000;
export const WINDOWS_ARGUMENT_OVERHEAD = 9;
export const WINDOWS_COMMAND_LIMIT = 7000;
export const WINDOWS_ESCAPE_EXPANSION = 5;
export const WINDOWS_PROCESS_LIMIT = 32_767;
export const WINDOWS_QUOTES_LENGTH = 3;

// copies
export const COPY_FOLDER_NAME = /^(?<pid>[1-9]\d{0,8})-[a-zA-Z0-9]+$/u;
export const COPY_FOLDER_TRIES = 5;
export const COPY_IGNORE_TEXT = '*\n';
const ESCAPED_COPIES_FOLDER = COPIES_FOLDER.replaceAll(REGEXP_SYNTAX_CHARACTERS, String.raw`\$&`);
export const COPY_ROOT = new RegExp(`^(?<repository>.*)/${ESCAPED_COPIES_FOLDER}/[^/]+(?<folder>/.*)?$`, 'u');
export const COPY_ROOT_FILES = [SETTINGS_FILE, PACKAGE_JSON, TSCONFIG_FILE, PYPROJECT_TOML] as const;
export const DECLARATION_CONFIG_EXTENSIONS = new Set(['.json', '.jsonc']);
export const DEPENDENCY_FILES: ReadonlySet<string> = new Set([PACKAGE_JSON, PYPROJECT_TOML]);
export const DEPENDENCY_REVISION_NOTE =
    'The dependency files in the working tree differ from the checked revision; the checks used the installed dependencies.';
export const FILES_BETWEEN_PAUSES = 64;

// fixes
export const FIX_CANCELED_MESSAGE = 'The fix was canceled.';
export const FIX_ROUNDS = 3;

// formatter checks
export const FORMATTER_CHECKS: ReadonlySet<string> = new Set([
    'format/prettier',
    'python/ruff-format',
    'swift/swiftformat',
    'bash/shfmt',
    'toml/taplo',
    'sql/sqlfluff',
]);

// placeholders
export const COMMAND_PLACEHOLDER = /\{(?<name>[a-z_]+)(?::(?<value>[^{}]+))?\}/gu;
export const CONFIG_PLACEHOLDER = /\{config_file:(?<name>[a-z0-9-]+)\}/gu;
export const EACH_PLACEHOLDER = /^\{each:(?<flag>[^:]+):(?<setting>[a-z0-9_.-]+)\}$/u;
export const FILES_PLACEHOLDER = /^\{files(?::prefix=(?<prefix>[^}]*))?\}$/u;
export const FILE_PLACEHOLDER = '{file}';
export const PATH_PLACEHOLDER = '<path>';
export const POINTER_PLACEHOLDER = /\{pointer:(?<name>[^}]+)\}/gu;
// SQLFluff on the 75 migrations of a Supabase project peaked at 3.4 GB with 16 workers and 1.4 GB with 4, and took 17 s
// and 23 s.
export const PROCESS_PLACEHOLDER_LIMIT = 4;
export const SETTING_ONLY_PLACEHOLDER = new RegExp(`^${SETTING_PLACEHOLDER.source}$`, 'u');
export const WORKSPACE_PLACEHOLDER = /^\{workspace:(?<name>[^}]+)\}$/u;

// run progress
export const PROGRESS_INTERVAL_MILLISECONDS = 10_000;
export const RUNNING_CHECKS_SHOWN = 3;
export const STAGED_FILES = 'the staged files';
export const WORKING_TREE = 'the working tree';

// run report
export const NO_FILES_MESSAGE = 'No matching files.';
export const REPORT_STAGES = {
    commit: ['commit'],
    push: ['push'],
    message: ['message'],
    manual: ['manual'],
    all: ['commit', 'push'],
} as const;

// stale ignores
export const STALE_IGNORE_EXPLANATION = {
    description: 'Each ignore of this check whose rule is a fingerprint hides a finding in a run of every file.',
    why: 'An ignore that hides nothing stays in `gspot.toml` after its object is fixed or gone, and hides the next finding that takes the same fingerprint.',
    fix: 'Remove the ignore with `gspot unignore <check> --rule <fingerprint>`.',
    example: 'An ignore of a function that a later migration drops reports `stale-ignore`.',
} as const satisfies RuleExplanation;
export const STALE_IGNORE_RULE = 'stale-ignore';

// tool failures
export const BROKEN_TOOL_ADVICE = `A tool in ${GSPOT_PATHS.nodeModules} failed to load. Run gspot install.`;
export const MISSING_GENERATED_FILE_MESSAGE = 'The generated file <path> is missing. Run gspot install.';
// Node prints one of these when a module fails to resolve or parse, before the tool runs.
export const MODULE_FAILURE =
    /\b(?:ERR_MODULE_NOT_FOUND|MODULE_NOT_FOUND|ERR_REQUIRE_ESM|ERR_PACKAGE_PATH_NOT_EXPORTED|ERR_UNSUPPORTED_DIR_IMPORT|ERR_INVALID_PACKAGE_CONFIG)\b|Cannot find (?:module|package)|does not provide an export named|^SyntaxError: /mu;
export const NO_ERROR_OUTPUT_MESSAGE = 'The tool printed no error output.';
export const OUT_OF_MEMORY = /JavaScript heap out of memory|Reached heap limit/u;
export const OUT_OF_MEMORY_MESSAGE =
    'The tool ran out of memory. If it read build output or a bundle, keep that folder in .gitignore, or add an [[ignore]] with its paths.';
export const PROCESS_KILLED_LINE = /^Command was killed with /u;

// tool outputs
export const EMPTY_FINDING_MESSAGE = 'The JSON report contains a finding without its mapped message.';
export const FILE_GROUP = '(?<file>';
export const FILE_LINK = /^file:\/\/\/[^\s#?]+/u;
export const INVALID_FINDING_MESSAGE = 'The JSON report contains an invalid finding object.';
export const JSON_PREVIEW_LENGTH = 80;
export const JSON_START = /[[{]/u;
export const KNIP_ISSUE_MESSAGES = new Map([
    ['binaries', 'Unlisted binary'],
    ['catalog', 'Unused catalog entry'],
    ['catalogReferences', 'Unresolved catalog reference'],
    ['cycles', 'Circular dependency'],
    ['dependencies', 'Unused dependency'],
    ['devDependencies', 'Unused development dependency'],
    ['duplicates', 'Duplicate export'],
    ['enumMembers', 'Unused exported enum member'],
    ['exports', 'Unused export'],
    ['files', 'Unused file'],
    ['namespaceMembers', 'Unused exported namespace member'],
    ['nsExports', 'Export in used namespace'],
    ['nsTypes', 'Exported type in used namespace'],
    ['optionalPeerDependencies', 'Referenced optional peer dependency'],
    ['types', 'Unused exported type'],
    ['unlisted', 'Unlisted dependency'],
    ['unresolved', 'Unresolved import'],
] as const);
export const LEADING_DOT_SLASH = /^\.\//u;
export const MISSING_RULE_HELP = 'This comment names a rule of a plugin that gspot does not run. Delete the comment.';
export const MISSING_RULE_MESSAGE = /^Definition for rule '.+' was not found\.$/u;
export const NO_OUTPUT_MESSAGE = 'The command printed nothing in place of a JSON report.';
export const RULE_GROUP = '(?<rule>';
export const SEMGREP_PARSE_ERRORS: ReadonlySet<string> = new Set(['ParseError', 'PartialParsing']);
export const SEMGREP_PARSE_EXIT = 3;
export const SEMGREP_PARSE_RULE = 'parse-error';
// Semgrep warns when a line holds a nosemgrep comment for one rule and a match of another rule, which it still reports.
export const SEMGREP_UNMATCHED_SUPPRESSION =
    /found 'nosem' comment with id '[^']+', but no corresponding rule trying '[^']+'/u;
export const TAPLO_OUTPUTS = [
    {
        format: 'regex',
        pattern: String.raw`^\s*┌─ (?<file>(?:[A-Za-z]:)?[^:]+):(?<line>\d+):(?<column>\d+)$`,
        message: 'The file does not parse as TOML.',
    },
    {
        format: 'regex',
        pattern: '^(?:--- a/|ERROR taplo:format_files: the file is not properly formatted path=")(?<file>.+?)"?$',
        message: 'Not formatted the way Taplo formats it.',
        fixable: '^(?:--- a/|ERROR taplo:format_files)',
    },
] satisfies CheckOutput[];
export const UNSAFE_FIXES: ReadonlySet<unknown> = new Set(['unsafe', 'display-only']);
