import { GITATTRIBUTES_FILE } from '#cli/config/parsers/formats.ts';
import { NODE_MODULES, EXECUTABLE_FILE, PERMISSION_BITS, OWNER_WRITABLE_FILE } from '#cli/config/system.ts';

// configuration detection
export const CONFIGURATION_ORIGINS = ['named', 'template', 'detected', 'suggested', 'required', 'always'] as const;
export const EVERY_REPOSITORY_EVIDENCE = 'every repository';

// conflict markers
export const CONFLICT_END = /^>{7}(?: |$)/u;
export const CONFLICT_SEPARATOR = /^={7}(?: |$)/u;
export const CONFLICT_START = /^<{7}(?: |$)/u;

// file selection
export const SETTING_PLACEHOLDER = /\{setting:(?<name>[a-z\d_.-]+)\}/gu;

// listing
export const ANY_FOLDER_PREFIX = '**/';
export const FILE_PREFIX_BYTES = 4096;
export const GITIGNORE_FILE = '.gitignore';
export const GIT_CHECK_IGNORE_ARGUMENTS = ['check-ignore', '--no-index', '-z', '--stdin'] as const;
export const GIT_INDEX_FILES_ARGUMENTS = ['ls-files', '--stage', '-z'] as const;
export const GIT_UNTRACKED_FILES_ARGUMENTS = ['ls-files', '--others', '--exclude-standard', '-z'] as const;
export const IGNORE_COMMENT_START = '#';
export const IGNORE_NEGATION_START = '!';
export const NEEDS_GIT_MESSAGE = 'gspot needs a Git repository. Run git init, then gspot init.';
export const ROOT_SCOPE = { path: '', origin: 'root' } as const;
export const SETTINGS_FILE = 'gspot.toml';

// file tags and kinds
export const BANNER_BYTES = 1024;
export const BINARY_EXTENSIONS: ReadonlySet<string> = new Set([
    '.png',
    '.jpg',
    '.jpeg',
    '.gif',
    '.webp',
    '.ico',
    '.bmp',
    '.tiff',
    '.heic',
    '.avif',
    '.mp3',
    '.mp4',
    '.mov',
    '.wav',
    '.m4a',
    '.aac',
    '.ogg',
    '.webm',
    '.flac',
    '.ttf',
    '.otf',
    '.woff',
    '.woff2',
    '.eot',
    '.zip',
    '.gz',
    '.tar',
    '.tgz',
    '.bz2',
    '.xz',
    '.7z',
    '.jar',
    '.pdf',
    '.wasm',
    '.so',
    '.dylib',
    '.dll',
    '.exe',
    '.a',
    '.o',
    '.bin',
    '.dat',
    '.db',
    '.sqlite',
    '.pyc',
    '.pyo',
    '.class',
    '.car',
    '.mlmodel',
    '.mlmodelc',
    '.p8',
    '.p12',
    '.cer',
    '.der',
    '.mobileprovision',
]);
export const BINARY_TAG = 'binary';
export const BUILD_LAUNCHERS = new Set(['gradlew', 'gradlew.bat', 'mvnw', 'mvnw.cmd']);
export const DEFAULT_DIALECT = 'bash';
export const DOCKERFILE_EXTENSION = '.dockerfile';
export const DOCKERFILE_FILENAME = /^Dockerfile(?:[-_][^.]+|\..+)?$/u;
export const DOCKERFILE_NAME = 'Dockerfile';
export const DOCKERIGNORE = '.dockerignore';
export const DOTENV_PREFIX = '.env';
export const ENV_EXECUTABLE_SUFFIX = '/env';
export const ENV_SPLIT_FLAG = '-S';
export const EXTENSION_TAGS: Readonly<Record<string, readonly string[]>> = {
    '.sh': ['shell', 'bash', 'text'],
    '.bash': ['shell', 'bash', 'text'],
    '.ksh': ['shell', 'ksh', 'text'],
    '.zsh': ['shell', 'zsh', 'text'],
    '.bats': ['shell', 'bats', 'text'],
    '.py': ['python', 'text'],
    '.pyi': ['python', 'pyi', 'text'],
    '.js': ['javascript', 'text'],
    '.mjs': ['javascript', 'text'],
    '.cjs': ['javascript', 'text'],
    '.jsx': ['javascript', 'jsx', 'text'],
    '.ts': ['typescript', 'text'],
    '.mts': ['typescript', 'text'],
    '.cts': ['typescript', 'text'],
    '.tsx': ['typescript', 'tsx', 'text'],
    '.vue': ['vue', 'source', 'text'],
    '.svelte': ['svelte', 'source', 'text'],
    '.astro': ['astro', 'source', 'text'],
    '.swift': ['swift', 'text'],
    '.sql': ['sql', 'text'],
    '.pgsql': ['sql', 'text'],
    '.psql': ['sql', 'text'],
    '.md': ['markdown', 'text'],
    '.mdx': ['markdown', 'text'],
    '.json': ['json', 'text'],
    '.jsonc': ['json', 'jsonc', 'text'],
    '.json5': ['json', 'text'],
    '.yml': ['yaml', 'text'],
    '.yaml': ['yaml', 'text'],
    '.toml': ['toml', 'text'],
    '.ini': ['ini', 'text'],
    '.cfg': ['ini', 'text'],
    '.css': ['css', 'text'],
    '.scss': ['scss', 'text'],
    '.html': ['html', 'text'],
    '.htm': ['html', 'text'],
    '.xml': ['xml', 'text'],
    '.plist': ['plist', 'xml', 'text'],
    '.entitlements': ['plist', 'xml', 'text'],
    '.xcconfig': ['xcconfig', 'text'],
    '.xcstrings': ['json', 'xcstrings', 'text'],
    '.storyboard': ['xml', 'text'],
    '.xib': ['xml', 'text'],
    '.svg': ['svg', 'xml', 'text'],
    '.txt': ['text'],
    '.env': ['dotenv', 'text'],
    '.conf': ['text'],
    '.webmanifest': ['json', 'text'],
};
export const FILENAME_TAGS: ReadonlyMap<string, readonly string[]> = new Map<string, readonly string[]>([
    [DOCKERFILE_NAME, ['dockerfile', 'text']],
    ['Makefile', ['makefile', 'text']],
    [GITIGNORE_FILE, ['text']],
    [GITATTRIBUTES_FILE, ['text']],
    ['.editorconfig', ['ini', 'text']],
    ['.nvmrc', ['text']],
    ['.node-version', ['text']],
    ['.python-version', ['text']],
    ['_headers', ['text']],
    ['_redirects', ['text']],
    ['LICENSE', ['text']],
    ['LICENSE.md', ['markdown', 'text']],
    ['CODEOWNERS', ['text']],
]);
export const GENERATED_HEADER_MARK = 'Generated by gspot';
export const GENERATED_HEADER_LINE = new RegExp(String.raw`^(?:#|//)\s*${GENERATED_HEADER_MARK}\b`, 'u');
export const GENERATOR_OUTPUT_BANNERS = [
    { tool: 'the @generated convention', pattern: /^[ \t]*(?:\/\/|#|\/?\*|<!--|--).*@generated\b/mu },
    { tool: 'go generate', pattern: /^\/\/ Code generated by .* DO NOT EDIT\./ },
    { tool: 'TanStack Router', pattern: /^\/\/ This file was automatically generated/ },
    { tool: 'uv', pattern: /^# This file was autogenerated by uv/ },
] as const;
export const HEADER_LINES_CHECKED = 3;
export const INTERPRETER_DIALECTS: ReadonlyMap<string, string> = new Map<string, string>([
    ['sh', 'sh'],
    ['dash', 'sh'],
    ['zsh', 'zsh'],
    ['ksh', 'ksh'],
    ['bats', 'bats'],
]);
export const KIND_ORIGINS = {
    default: 'default',
    gspot: 'gspot',
    buildLauncher: 'build launcher',
    banner: 'banner',
    content: 'content',
    license: 'license',
    vendoredFolder: 'folder',
} as const;
export const LICENSE_FILE = /^(?:LICEN[CS]E|COPYING)(?:$|[.-])/iu;
export const LICENSE_TAGS = new Set(['text', 'markdown']);
export const MARKDOWN_EXTENSION = '.md';
export const NOTICE_FILE = /^NOTICE(?:$|[.-])/iu;
export const RUNTIME_TAG = 'runtime:';
export const SCRIPT_TAG = 'shell';
export const SHEBANG_INTERPRETERS: ReadonlyMap<string, string> = new Map<string, string>([
    ['bash', 'shell'],
    ['bats', 'shell'],
    ['sh', 'shell'],
    ['zsh', 'shell'],
    ['dash', 'shell'],
    ['ksh', 'shell'],
    ['python', 'python'],
    ['python3', 'python'],
    ['node', 'node'],
    ['bun', 'node'],
    ['deno', 'node'],
    ['tsx', 'node'],
]);
export const SHEBANG_PREFIX = '#!';
export const SHEBANG_TAGS: Readonly<Record<string, readonly string[]>> = {
    shell: ['shell', 'executable', 'text'],
    python: ['python', 'executable', 'text'],
    node: ['javascript', 'node', 'executable', 'text'],
};
export const SOURCE_KIND = { kind: 'source', origin: KIND_ORIGINS.default } as const;
export const TEXT_TAG = 'text';
export const TRAILING_VERSION = /(?<![\d.])[\d.]+$/u;
export const VENDORED_FOLDERS: ReadonlySet<string> = new Set([
    'vendor',
    'third_party',
    'third-party',
    NODE_MODULES,
    'Pods',
    'Carthage',
    '.build',
]);

// file writes
export const EMPTY_JSON_TEXT = '{}\n';
export const TOML_BARE_KEY = /^[\w-]+$/u;
export const TRAILING_BLANK_LINE = /(\r?\n)\r?\n$/u;

// git attributes
export const DIFF_ATTRIBUTE = 'diff';
export const FILTER_ATTRIBUTE = 'filter';
export const GENERATED_ATTRIBUTE = 'linguist-generated';
export const TEXT_ATTRIBUTE = 'text';
export const VENDORED_ATTRIBUTE = 'linguist-vendored';
export const GIT_CHECK_ATTRIBUTES_ARGUMENTS = [
    'check-attr',
    '--stdin',
    '-z',
    GENERATED_ATTRIBUTE,
    VENDORED_ATTRIBUTE,
    TEXT_ATTRIBUTE,
    DIFF_ATTRIBUTE,
    FILTER_ATTRIBUTE,
] as const;
export const LFS_FILTER = 'lfs';
export const SET_STATE = 'set';
export const SET_VALUES: ReadonlySet<string> = new Set([SET_STATE, 'true']);
export const UNSET_STATE = 'unset';

// git file modes
export const GITLINK_MODE = '160000';
export const SYMLINK_MODE = '120000';
export const GIT_FILE_MODES = {
    '100644': OWNER_WRITABLE_FILE,
    '100755': EXECUTABLE_FILE,
    [SYMLINK_MODE]: PERMISSION_BITS,
} as const;
export const GIT_MODES = [
    ...(Object.keys(GIT_FILE_MODES) as Array<keyof typeof GIT_FILE_MODES>),
    GITLINK_MODE,
] as const;

// mise config files
export const MISE_CONFIG_GLOB = '.mise/conf.d/*.toml';
export const MISE_FILES = [
    '.mise.local.toml',
    'mise.local.toml',
    '.mise.toml',
    'mise.toml',
    'mise/config.toml',
    '.mise/config.toml',
    '.config/mise.toml',
    '.config/mise/config.toml',
] as const;
// A local mise file stays on one machine, so CI and the other clones of the repository never read it.
export const MISE_SHARED_FILES = MISE_FILES.filter((file) => !file.endsWith('.local.toml'));
