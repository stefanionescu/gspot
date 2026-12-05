// ini
export const EDITORCONFIG_COMMENT = /^\s*[#;]/u;
export const EDITORCONFIG_SECTION = /^\s*\[(.+)\]\s*$/u;

// json
export const JSONC_OPTIONS = { allowTrailingComma: true } as const;

// managed blocks
export const AGENTS_FILE = 'AGENTS.md';
export const GITATTRIBUTES_FILE = '.gitattributes';
export const BLOCK_STYLES = { [AGENTS_FILE]: 'markdown', [GITATTRIBUTES_FILE]: 'hash' } as const;
export const LEADING_NEWLINE = /^\r?\n/u;
export const MARKERS = {
    markdown: { start: '<!-- >>> gspot managed >>> -->', end: '<!-- <<< gspot managed <<< -->', gap: '\n\n' },
    hash: { start: '# >>> gspot managed >>>', end: '# <<< gspot managed <<<', gap: '\n' },
} as const;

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

// toml
export const CONFIG_TOML_FORMAT = { inlineTableStart: Number.MAX_SAFE_INTEGER, bracketSpacing: false } as const;
export const EDITED_TOML_FORMAT = { inlineTableStart: 2, bracketSpacing: false, trailingComma: false } as const;
export const MESSAGE_END = /[.:]$/u;
export const MISSING_RANGE_MESSAGE = 'The TOML parser omitted a source range.';
export const SETTINGS_TOML_FORMAT = { inlineTableStart: 1, bracketSpacing: false, trailingComma: false } as const;
export const TABLE_PROPERTY_FLAGS = { enumerable: true, writable: true, configurable: true } as const;
export const TOOL_PROJECT_TOML_FORMAT = { inlineTableStart: 1, bracketSpacing: false } as const;

// yaml
export const YAML_FORMAT = { lineWidth: 0 } as const;
export const YAML_OPTIONS = { merge: true, logLevel: 'error' } as const;
export const YAML_POSITION_OPTIONS = { keepSourceTokens: true, prettyErrors: false } as const;
