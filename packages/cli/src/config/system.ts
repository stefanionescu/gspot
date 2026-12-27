// command errors
export const ERROR_CODES = [
    'arguments',
    'canceled',
    'configuration',
    'filesystem',
    'git',
    'install',
    'parse',
    'runtime',
    'settings',
    'tool',
    'unexpected',
    'writing',
] as const;

// file modes
export const EXECUTABLE_BITS = 0o111;
export const EXECUTABLE_FILE = 0o755;
export const MODE_BITS = 0o7777;
export const OWNER_WRITABLE_FILE = 0o644;
export const OWNER_WRITE_BIT = 0o200;
export const PERMISSION_BITS = 0o777;
export const PRIVATE_FILE = 0o600;
export const PRIVATE_FOLDER = 0o700;
export const READ_ONLY_FILE = 0o444;
export const WRITABLE_FILE = 0o666;
export const WRITE_FAILURE_CODES = ['EACCES', 'EPERM', 'EROFS'] as const;

// folder names
export const GIT_METADATA_NAME = '.git';
export const GSPOT_FOLDER = '.gspot';
export const NODE_MODULES = 'node_modules';
export const PYTHON_ENVIRONMENT_FOLDER = '.venv';
export const INSTALLED_DEPENDENCY_FOLDERS: ReadonlySet<string> = new Set([
    NODE_MODULES,
    'bower_components',
    PYTHON_ENVIRONMENT_FOLDER,
    'venv',
    'Pods',
    'DerivedData',
    '.build',
]);

// host and cache
export const CACHE_FOLDER_MESSAGE =
    'The cache folder must be an absolute path. Set XDG_CACHE_HOME or LOCALAPPDATA to an absolute path.';
export const CACHE_FOLDER_NAME = 'gspot';
export const CLI_PACKAGE_JSON = '@gspothq/cli/package.json';
export const OPERATING_SYSTEMS = [
    { nodeName: 'darwin', name: 'macos', label: 'macOS' },
    { nodeName: 'linux', name: 'linux', label: 'Linux' },
    { nodeName: 'win32', name: 'windows', label: 'Windows' },
] as const;

// missing prerequisites
export const MISSING_KINDS = ['tool', 'environment', 'service'] as const;

// paths
export const DECLARATION_EXTENSIONS: readonly string[] = ['.d.ts', '.d.mts', '.d.cts'];
export const DRIVE_LETTER = /^[a-z]:/iu;
export const EXECUTABLE_LAYOUTS = {
    windows: {
        environmentFolder: 'Scripts',
        environmentSuffix: '.exe',
    },
    posix: {
        environmentFolder: 'bin',
        environmentSuffix: '',
    },
} as const;
export const FILE_ENCODING_MESSAGE = '{path} is not UTF-8 text. Save it as UTF-8, then run the command again.';
export const LEADING_SLASH = /^\//u;
export const LINK_REFUSAL = 'is a link. gspot does not write through links.';
export const MISSING_PATH_CODES: ReadonlySet<string> = new Set(['ENOENT', 'ENOTDIR']);
export const MISSING_TRACKED_FILE_MESSAGE = '{path} is tracked but missing. Restore it or commit its deletion.';
export const PATH_SEPARATORS = /[\\/]/u;
export const RESERVED_SEGMENTS: ReadonlySet<string> = new Set(['', '.', '..']);
export const TRAILING_SLASH = /\/$/u;
export const UNREADABLE_FILE_CODES = ['EACCES', 'EPERM', 'EISDIR'] as const;
export const UNSAFE_PATH_MESSAGE =
    '{path} is not a safe repository-relative path. Choose a path inside the repository.';

// patterns
export const FOLDER_CONTENTS = '/**';
export const GLOB_EXCLUDE = '!';
// A leading ! marks a pattern that leaves out the paths it matches, except where it opens an extglob such as
// !(generated)/**, which selects every path outside that folder.
export const GLOB_EXCLUSION = /^!(?!\()/u;
export const GLOB_SPECIAL_CHARACTERS = /["*?{}[\]()!+@,|]/gu;
export const LOCAL_PATH_PREFIX = './';
export const PARENT_SEGMENT = /(?:^|[/{,])\.\.(?=[/},]|$)/u;
export const REGEXP_SYNTAX_CHARACTERS = /[$()*+.?[\\\]^{|}]/gu;

// units
export const BYTES_PER_KILOBYTE = 1024;
export const BYTES_PER_MEGABYTE = BYTES_PER_KILOBYTE * BYTES_PER_KILOBYTE;
export const HEXADECIMAL_RADIX = 16;
export const MILLISECONDS_PER_SECOND = 1000;
export const MINUTES_PER_DAY = 1440;
export const OCTAL_RADIX = 8;
const SECONDS_PER_MINUTE = 60;
export const SECONDS_PER_DAY = MINUTES_PER_DAY * SECONDS_PER_MINUTE;
export const MILLISECONDS_PER_DAY = SECONDS_PER_DAY * MILLISECONDS_PER_SECOND;

// processes
export const CANCELED_START_MESSAGE = 'The command was canceled before it started.';
export const EMPTY_COMMAND_MESSAGE = 'An empty command cannot run.';
export const EXIT_CLEANUP_MILLISECONDS = 10;
export const FAILED_CODE = 1;
export const GIT_PROGRAM = 'git';
export const MISE_PROGRAM = 'mise';
export const MISSING_CODE = 127;
export const NODE_PROGRAM = 'node';
export const NPM_PROGRAM = 'npm';
export const OUTPUT_CLOSE_MILLISECONDS = 5000;
export const OUTPUT_LIMIT = 256 * BYTES_PER_MEGABYTE;
export const OUTPUT_POLL_MILLISECONDS = 1000;
export const TASKKILL_PROGRAM = 'taskkill';
export const UV_PROGRAM = 'uv';
export const OUTSIDE_PROGRAMS: ReadonlySet<string> = new Set([
    'bun',
    GIT_PROGRAM,
    MISE_PROGRAM,
    NODE_PROGRAM,
    NPM_PROGRAM,
    'pnpm',
    TASKKILL_PROGRAM,
    UV_PROGRAM,
    'yarn',
]);
export const OVER_LIMIT_COMPLETION = {
    failed: true,
    code: 'ERR_OUTPUT_LIMIT',
    stdout: '',
    stderr: 'The command wrote more output than gspot reads from one command.',
} as const;
export const PATHEXT_DEFAULT = '.COM;.EXE;.BAT;.CMD';
export const PROCESS_CLEANUP_MESSAGE = 'Tool execution and process cleanup failed.';
export const STACK_FRAME_LINE = /^\s+at /u;
export const STOP_GRACE_MILLISECONDS = 3000;
export const STOP_POLL_MILLISECONDS = 20;
export const TAIL_LINES = 20;
export const TASKKILL_FLAGS = ['/T', '/F'] as const;
export const TASKKILL_GONE_CODE = 128;
export const TASKKILL_MISSING_MESSAGE = `Cannot stop the tool and its child processes: ${TASKKILL_PROGRAM} is not on PATH.`;
export const TASKKILL_PID_FLAG = '/pid';
export const UNSTARTED_COMPLETION = { failed: true, stdout: '', stderr: '' } as const;
export const UNSTOPPED = { timedOut: false, canceled: false } as const;

// temporary files
export const TEMPORARY_FILE_PREFIX = '.gspot-';
export const TEMPORARY_FILE_SUFFIX = '.tmp';
export const TEMPORARY_FILE_NAME = new RegExp(
    `^\\${TEMPORARY_FILE_PREFIX}(?<pid>[1-9]\\d{0,8})-[\\da-f-]{36}\\${TEMPORARY_FILE_SUFFIX}$`,
    'u',
);
export const TEMPORARY_REMOVAL_OPTIONS = { recursive: true, force: true, maxRetries: 5, retryDelay: 100 } as const;

// terminal and exit codes
const ESCAPE_CODE_POINT = 0x1b;
export const EXIT_ERROR = 2;
export const EXIT_FINDINGS = 1;
export const JSON_FLAG = '--json';
export const PROGRESS_CLEAR = '\r\u{1B}[2K';
export const RESULT_JSON_INDENT = 2;
export const SIGNAL_EXIT_CODES = { SIGHUP: 129, SIGINT: 130, SIGTERM: 143 } as const;
export const TERMINAL_COLOR_SEQUENCE = new RegExp(
    String.raw`(${String.fromCodePoint(ESCAPE_CODE_POINT)}\[(?:2|22|3[1236]|39)m)`,
    'u',
);
export const TERMINAL_CONTROL_CHARACTERS = /[^\P{Cc}\t\n]|\p{Cf}/gu;
export const VERBOSE_FLAG = '--verbose';

// text messages
export const LIST_LIMIT = 8;
export const MESSAGE_END = /[.:]$/u;
export const SIMILAR_NAME_LIMIT = 3;
export const TYPO_FRACTION = 3;
export const TYPO_MIN = 1;

// text quoting
export const UNQUOTED_ARGUMENT = /^[\w@:./-]+$/u;

// whitespace
export const LINE_BREAK = /\r?\n/u;
export const NOT_LINE_BREAK = /[^\r\n]/gu;
export const WHITESPACE_RUN = /\s+/gu;
