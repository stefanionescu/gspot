import type { TomlKind } from '#cli/types/parsers/formats.ts';

// cloudflare
export const BLOCK_PATH_MESSAGE = 'Start this block with a path beginning with / or an https:// address.';
export const DETACH_PREFIX = '! ';
export const HEADER_WITHOUT_PATH_MESSAGE = 'Add a path line before this header.';
export const HTTP_HEADER_LINE = /^[A-Za-z!][\w!#$%&'*+.^`|~-]*:\s*\S/u;
export const INDENTED_LINE = /^\s/u;
export const MALFORMED_HEADER_MESSAGE = 'Write this header as Name: value.';
export const PATH_PREFIXES = ['/', 'https://'] as const;

// dockerfile
export const DOCKER_INSTRUCTION = /^[ \t]*(?<name>[A-Za-z]+)[ \t](?<text>(?:[^\n\\]|\\\r?\n|\\[\s\S])*)$/gmu;

// dockerignore
export const EDGE_SLASHES = /^\/|\/$/gu;

// file extensions
export const INI_EXTENSIONS: ReadonlySet<string> = new Set(['.ini', '.cfg']);
export const JSONC_EXTENSION = '.jsonc';
export const JSON_EXTENSION = '.json';
export const TOML_EXTENSION = '.toml';
export const YAML_EXTENSIONS: readonly string[] = ['.yml', '.yaml'];

// ini
export const EDITORCONFIG_COMMENT = /^\s*[#;]/u;
export const EDITORCONFIG_SECTION = /^\s*\[(.+)\]\s*$/u;

// json
export const DEFAULT_JSON_INDENT = '  ';
export const JSONC_OPTIONS = { allowTrailingComma: true } as const;
export const JSON_INDENT_PATTERN = /^[\t ]+(?=")/mu;

// managed blocks
export const AGENTS_FILE = 'AGENTS.md';
export const GITATTRIBUTES_FILE = '.gitattributes';
export const BLOCK_STYLES = { [AGENTS_FILE]: 'markdown', [GITATTRIBUTES_FILE]: 'hash' } as const;
export const LEADING_NEWLINE = /^\r?\n/u;
export const MARKERS = {
    markdown: { start: '<!-- >>> gspot managed >>> -->', end: '<!-- <<< gspot managed <<< -->', gap: '\n\n' },
    hash: { start: '# >>> gspot managed >>>', end: '# <<< gspot managed <<<', gap: '\n' },
} as const;

// markdown
export const FENCE_TITLE = /(?:^|\s)title=(?:"([^"]*)"|'([^']*)'|([^\s"']*))/u;

// nginx
export const ESCAPED_CHARACTER = /\\([trn"'\\])/gu;
export const ESCAPE_LENGTH = 2;
export const NGINX_ESCAPES: Readonly<Record<string, string>> = {
    t: '\t',
    r: '\r',
    n: '\n',
    '"': '"',
    "'": "'",
    '\\': '\\',
};
export const NGINX_PUNCTUATION = new Set([';', '{', '}']);
export const QUOTED_ARGUMENT = /^(["'])([\s\S]*)\1$/u;
export const WHITESPACE_CHARACTER = /\s/u;
export const WORD_START_STOPS = /[\s"'{};#\\]/u;
export const WORD_STOPS = /[\s{};\\]/u;

// sitemap
export const SITEMAP_LOCATION = /<loc>(?:\s*<!\[CDATA\[(?<cdata>[\s\S]*?)\]\]>\s*|(?<url>[^<]*))<\/loc>/gu;

// toml
export const CONFIG_TOML_FORMAT = { inlineTableStart: Number.MAX_SAFE_INTEGER, bracketSpacing: false } as const;
export const EDITED_TOML_FORMAT = { inlineTableStart: 2, bracketSpacing: false, trailingComma: false } as const;
export const MISSING_RANGE_MESSAGE = 'The TOML parser omitted a source range.';
export const SETTINGS_TOML_FORMAT = { inlineTableStart: 1, bracketSpacing: false, trailingComma: false } as const;
export const TABLE_PROPERTY_FLAGS = { enumerable: true, writable: true, configurable: true } as const;
// toml-patch types the kind of a node with an enum that it does not export, so gspot tells nodes apart by their fields.
// This map names the kinds that the fields cannot tell apart: an array of tables from a table, and an inline array from
// an inline table.
export const TOML_KINDS: ReadonlyMap<string, TomlKind> = new Map<string, TomlKind>([
    ['InlineArray', 'inline-array'],
    ['TableArray', 'table-array'],
]);
export const TOOL_PROJECT_TOML_FORMAT = { inlineTableStart: 1, bracketSpacing: false } as const;

// yaml
export const YAML_FORMAT = { lineWidth: 0 } as const;
export const YAML_OPTIONS = { merge: true, logLevel: 'error' } as const;
export const YAML_POSITION_OPTIONS = { keepSourceTokens: true, prettyErrors: false } as const;
