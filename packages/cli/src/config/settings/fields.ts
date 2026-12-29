import type { ReasonedFieldDefinitions } from '#cli/types/settings.ts';

// format fields
export const ARROW_PARENS = ['always', 'avoid'] as const;
export const FORMAT_INDENT_STYLES = ['space', 'tab'] as const;
export const FORMAT_OVERRIDE_MIN_FIELDS = 2;
export const INDENT_DEFAULT = 4;
export const INDENT_MAX = 8;
export const PRINT_WIDTH_DEFAULT = 120;
export const PRINT_WIDTH_MAX = 400;
export const PRINT_WIDTH_MIN = 40;
export const PROSE_WRAPS = ['always', 'never', 'preserve'] as const;
export const QUOTE_STYLES = ['single', 'double'] as const;
export const TRAILING_COMMAS = ['all', 'es5', 'none'] as const;

// limit fields
export const LIMIT_DEFINITIONS = {
    max_file_lines: {
        configurations: ['sql', 'structure'],
        description:
            'The most lines one file may have, not counting blank lines, comment-only lines, and the lines of Python docstrings. In a JSX or TSX file, a line that holds only `{/* */}` counts as code. In Vue, Svelte, and Astro markup, a comment inside an expression such as `{ }` or `{{ }}` counts as code. In Astro markup, a `{/* */}` that holds only a comment counts as a comment. A comment opener inside a string or an attribute value can hide the lines up to the next closer.',
        language_defaults: { sql: 2000, bash: 140 },
        reason_for: 'raising',
        default: 300,
    },
    max_function_lines: {
        configurations: ['structure'],
        description: 'The most lines one function may have.',
        language_defaults: { bash: 40, sql: 100 },
        reason_for: 'raising',
        default: 60,
    },
    max_function_parameters: {
        configurations: ['structure'],
        description: 'The most parameters one function may take.',
        reason_for: 'raising',
        default: 7,
    },
    max_function_statements: {
        configurations: ['structure'],
        description: 'The most statements one function may have.',
        reason_for: 'raising',
        default: 30,
    },
    max_block_nesting: {
        configurations: ['structure'],
        description: 'How deep blocks may nest inside one function.',
        reason_for: 'raising',
        default: 3,
    },
    max_callback_nesting: {
        configurations: ['structure'],
        description: 'How deep callbacks may nest.',
        reason_for: 'raising',
        default: 3,
    },
    max_cognitive_complexity: {
        configurations: ['structure'],
        description:
            'The highest cognitive score one function may have; the score grows as the function gets harder to follow.',
        reason_for: 'raising',
        default: 15,
    },
    max_cyclomatic_complexity: {
        configurations: ['structure'],
        description: 'The most paths that may run through one function.',
        reason_for: 'raising',
        default: 8,
    },
    max_function_branches: {
        configurations: ['structure'],
        description: 'The most branches one function may have.',
        reason_for: 'raising',
        default: 8,
    },
    max_function_returns: {
        configurations: ['structure'],
        description: 'The most return statements one function may have.',
        reason_for: 'raising',
        default: 4,
    },
    max_function_assignments: {
        configurations: ['structure'],
        description: 'The most variable assignments one shell function may make.',
        reason_for: 'raising',
        default: 8,
    },
    max_closure_lines: {
        configurations: ['structure'],
        description: 'The most lines one Swift closure may have.',
        reason_for: 'raising',
        default: 60,
    },
    max_type_lines: {
        configurations: ['structure'],
        description: 'The most lines one Swift type body may have.',
        reason_for: 'raising',
        default: 300,
    },
    max_index_exports: {
        configurations: ['structure'],
        description: 'The most re-exports one index file may hold.',
        reason_for: 'raising',
        default: 20,
    },
    trivial_function_statements: {
        configurations: ['structure'],
        description: 'A function with this many statements or fewer, nested functions included, is reported.',
        reason_for: 'lowering',
        default: 2,
    },
    min_shared_prefix_files: {
        configurations: ['structure'],
        description: 'The number of siblings sharing a name prefix that makes a finding.',
        reason_for: 'raising',
        default: 2,
    },
} as const satisfies ReasonedFieldDefinitions;

// percentage field
export const MAX_PERCENTAGE = 100;

// relative path field
export const RELATIVE_PATH_PATTERN = new RegExp(
    String.raw`^(?!!?(?:/|\.\.(?:/|$)))(?![\s\S]*/\.\.(?:/|$))(?:[^\\:\u0000-\u001f\u007f-\u009f]|\\[()\[\]{}*?!+@,|])+$`,
    'u',
);

// setting metadata
export const PATH_ROLES = ['source', 'destination', 'build', 'file', 'glob'] as const;
export const SETTING_TYPES = ['number', 'string', 'path', 'boolean', 'list', 'table'] as const;

// setting origins
export const SETTING_ORIGIN_KINDS = ['default', 'configuration', 'root', 'scope', 'unset'] as const;

// setting reasons
export const REASON_DESCRIPTIONS = {
    raising: 'Why this code needs more than the default; required when you raise the value.',
    lowering: 'Why this code needs less than the default; required when you lower the value.',
    adding: 'Why these entries belong; required when you add an entry.',
    disabling: 'Explain why this project accepts every entry when you clear the list.',
} as const;
export const REMOVAL_REASON_DESCRIPTION = 'Why you removed this configuration, in two or more words.';
