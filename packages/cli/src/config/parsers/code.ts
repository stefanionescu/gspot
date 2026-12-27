import type { BashForm } from '#cli/types/parsers.ts';
import { RUNTIME_TAG } from '#cli/config/parsers/projects.ts';

// bash
export const ALL_POSITIONAL_PARAMETERS = new Set(['@', '*', '#']);
export const BASH_BRANCH_NODES: readonly string[] = [
    'if_statement',
    'elif_clause',
    'case_item',
    'while_statement',
    'for_statement',
    'c_style_for_statement',
];
export const BASH_COMMAND_NODES: ReadonlySet<string> = new Set(['command', 'declaration_command']);
export const BASH_COMPOUND_NODES: readonly string[] = [
    'if_statement',
    'while_statement',
    'for_statement',
    'c_style_for_statement',
    'case_statement',
];
export const EMPTY_ASSIGNMENT = /^[a-z_]\w*=(?:""|'')?$/iu;
export const END_OF_OPTIONS = '--';
export const EXPANSION_NODES: readonly string[] = ['simple_expansion', 'expansion'];
export const FLAG_PREFIX = /^(?:--[^=]+=|-+)/u;
export const FOR_HEADER_FIELDS = ['initializer', 'condition', 'update'] as const;
export const GETOPTS_COMMAND = 'getopts';
export const GLOBAL_DECLARATION_FLAG = /^-[a-zA-Z]*g/u;
export const LOCAL_DECLARATION_WORDS = new Set(['local', 'declare', 'typeset']);
export const POSITIONAL_PARAMETER = /^[1-9]\d*$/u;
export const REMOVE_FILE_COMMAND = 'rm';
export const SHIFT_COMMAND = 'shift';
export const TEMPORARY_FILE_COMMAND = 'mktemp';
export const TEMPORARY_VALUE_NODES: ReadonlySet<string> = new Set(['string', 'command_substitution']);

// bash forms and traps
export const BASH_TOKEN_FORMS: Readonly<Record<string, Readonly<Record<string, BashForm>>>> = {
    function_definition: { function: 'function-keyword' },
    declaration_command: { typeset: 'typeset' },
    file_redirect: { '&>': 'combined-redirect', '&>>': 'combined-redirect' },
    pipeline: { '|&': 'combined-pipe' },
    ERROR: { for: 'brace-for' },
};
// Each runs the program that its first argument names, after its options and its environment assignments.
export const DELEGATING_COMMANDS: ReadonlySet<string> = new Set([
    'command',
    'doas',
    'env',
    'exec',
    'nice',
    'nohup',
    'sudo',
    'time',
]);
export const DOWNLOAD_COMMANDS: ReadonlySet<string> = new Set(['curl', 'wget']);
export const FORWARDED_ARGUMENTS: ReadonlySet<string> = new Set(['"$@"', '"$*"']);
export const IFS_VARIABLE = 'IFS';
export const INTERPRETER_COMMANDS: ReadonlySet<string> = new Set(['sh', 'bash', 'dash', 'ash', 'zsh']);
export const PROGRAM_PREFIX_ARGUMENT = /^(?:-|[A-Za-z_]\w*=)/u;
export const SAVED_IFS = /\$\{?IFS\}?/u;
export const SEQUENCE_COMMAND = 'seq';
export const STRING_EXPANSION_NODES = [...EXPANSION_NODES, 'command_substitution', 'arithmetic_expansion'];
export const TRAP_COMMAND = 'trap';
export const TRAP_SOURCE_ROWS = /\n/gu;
export const TRAP_STRING_ESCAPES = /\\(["\\$\u{60}\n])|\n/gu;

// comments
export const BLOCK_COMMENT_END = /\*\/\s*$/u;
export const COMMENT_EXPRESSION = /\{\/\*(?:(?!\*\/)[\s\S])*\*\/\}/gu;
export const COMMENT_NODES = ['comment', 'multiline_comment'] as const;
export const HTML_ALTERNATE_COMMENT_END = '--!>';
// A browser ends a comment at its first --> or --!>, and closes a <!--> or <!---> at once, as an empty comment. The html
// grammar misses --!>, and reads an empty comment as the start of a comment that runs to the next -->.
export const HTML_COMMENT = /<!--(?:(?<empty>-?>)|[\s\S]*?--!?>)/gu;
export const HTML_COMMENT_END = /--!?>\s*$/u;
export const HTML_EMPTY_COMMENT = /<!---?>/gu;
// An empty comment is a comment only in markup text, not inside a comment, an attribute value, or raw text.
export const MARKUP_TEXT_NODES: ReadonlySet<string> = new Set(['document', 'element', 'text']);
export const MDX_ESM = /^(?:import|export) [\s\S]*?(?=\r?\n[ \t]*\r?\n|(?![\s\S]))/gmu;
// The html and css grammars read a comment marker inside an attribute value or a string as the start of a comment.
export const QUOTED_VALUE_NODES: ReadonlySet<string> = new Set(['quoted_attribute_value', 'string_value']);
// The css grammar misses an SCSS // comment after a variable, a @use, or a @mixin. A // that starts a style line therefore
// opens a comment that runs to the end of the line.
export const STYLE_LINE_COMMENT = /\/\/[^\n\r]*/gu;
export const YAML_SCALAR_TOKENS: ReadonlySet<string> = new Set(['doc-mode', 'flow-error-end', 'scalar']);

// components
export const ASTRO_EXTENSION = '.astro';
export const ASTRO_FRONT_MATTER = /^\u{FEFF}?---[\t ]*\r?\n((?:[^\n]*\n)*?)---[\t ]*(?:\r?\n|$)/u;
export const COMPONENT_EXTENSION = /\.(?:vue|svelte|astro)$/iu;
// The component parser reads each block with its grammar, and gspot install downloads all of them for a component file.
export const COMPONENT_GRAMMARS = {
    jsxScript: 'tsx',
    markup: 'html',
    script: 'typescript',
    style: 'css',
} as const;
export const SCRIPT_LANGUAGE_ATTRIBUTE = /\blang\s*=\s*["'](?<language>[^"']+)["']/u;
export const TSX_LANGUAGES: readonly string[] = ['jsx', 'tsx', 'mtsx'];

// python
export const DOCSTRING_PREFIXES = /^[RU]*[BFT][BFRTU]*["']/iu;
export const PYTHON_DEFINITION_NODES = ['class_definition', 'function_definition'] as const;
export const PYTHON_EXTENSION = '.py';
export const PYTHON_EXTENSIONS = [PYTHON_EXTENSION, '.pyi'] as const;
export const PYTHON_FROM_STATEMENT = 'import_from_statement';
export const PYTHON_FUNCTION_NODES = ['function_definition', 'lambda'] as const;
export const PYTHON_IMPORT_STATEMENT = 'import_statement';
export const PYTHON_MODULE_SUFFIXES = [...PYTHON_EXTENSIONS, '/__init__.py', '/__init__.pyi'] as const;
export const RELATIVE_IMPORT = 'relative_import';

// environment reads
export const JAVASCRIPT_DEFAULT_OPERATORS: ReadonlySet<string> = new Set(['??', '||']);
export const JAVASCRIPT_ENVIRONMENT_FIELDS: ReadonlySet<string> = new Set([
    'process.env',
    'Bun.env',
    'import.meta.env',
]);
export const JAVASCRIPT_ENVIRONMENT_GETTERS: ReadonlySet<string> = new Set(['Deno.env.get']);
export const JAVASCRIPT_LITERAL_NODES: ReadonlySet<string> = new Set(['number', 'regex']);
export const JAVASCRIPT_PROPERTY_NODES: ReadonlySet<string> = new Set([
    'property_identifier',
    'shorthand_property_identifier_pattern',
]);
export const MAXIMUM_CODE_POINT = 0x10_ff_ff;
export const OS_ENVIRONMENT_MEMBERS = { environ: 'environ', getenv: 'getenv' } as const;
export const OS_MODULE = 'os';
export const PYTHON_DECLARATION_NODES = [
    'assignment',
    'for_statement',
    'function_definition',
    'class_definition',
    'parameters',
] as const;
export const PYTHON_IMPORT_NODES = new Set([PYTHON_IMPORT_STATEMENT, PYTHON_FROM_STATEMENT, 'future_import_statement']);
export const PYTHON_LITERAL_NODES: ReadonlySet<string> = new Set(['string', 'integer', 'float', 'true', 'false']);
export const PYTHON_RAW_STRING_PREFIX = /^[BFTU]*R[BFRTU]*["']/iu;
export const PYTHON_SCOPE_NODES: ReadonlySet<string> = new Set(['function_definition', 'class_definition', 'lambda']);
export const PYTHON_STRING_ESCAPE = /\\(?:x([\da-f]{2})|u([\da-f]{4})|U([\da-f]{8})|([0-7]{1,3})|([\s\S]))/giu;
export const PYTHON_STRING_ESCAPES: Readonly<Record<string, string>> = {
    n: '\n',
    r: '\r',
    t: '\t',
    b: '\b',
    f: '\f',
    v: '\v',
    a: '\u{7}',
    '\\': '\\',
    "'": "'",
    '"': '"',
    '\n': '',
};
export const SWIFT_ENVIRONMENT = 'ProcessInfo.processInfo.environment';
export const VARIABLE_NAME = /^[A-Z_][A-Z0-9_]*$/u;

// swift
export const PRIVATE_SWIFT_VISIBILITIES: ReadonlySet<string> = new Set(['private', 'fileprivate']);
export const SWIFT_ATTRIBUTE_NODE = 'attribute';
export const SWIFT_CALL_NODE = 'call_expression';
export const SWIFT_EXTENSION = '.swift';
export const SWIFT_IDENTIFIER_NODE = 'identifier';
export const SWIFT_IMPORT_NODE = 'import_declaration';
export const SWIFT_IMPORT_TAG = 'swift-import:';
export const SWIFT_TAG_WORDS = /SwiftUI|UIKit|XCTest|Testing|@Test|@Suite|testTarget/u;
export const SWIFT_TEST_ATTRIBUTES: ReadonlySet<string> = new Set(['Test', 'Suite', 'Testing.Test', 'Testing.Suite']);
export const SWIFT_TEST_MODULES: ReadonlySet<string> = new Set(['XCTest', 'Testing']);
export const SWIFT_TEST_TAG = 'swift-test';
export const SWIFT_TEST_TARGET_CALLS: ReadonlySet<string> = new Set(['.testTarget', 'Target.testTarget']);
export const SWIFT_TEST_TARGET_TAG = 'swift-test-target';
export const SWIFT_TYPE_NODE = 'user_type';

// grammars
export const FENCE_GRAMMARS = ['bash', 'typescript', 'tsx', 'javascript', 'python'] as const;
export const GRAMMARS_FOLDER = 'grammars';
export const GRAMMAR_EXTENSIONS: Readonly<Record<string, readonly string[]>> = {
    javascript: ['.js', '.mjs', '.cjs', '.jsx'],
    typescript: ['.ts', '.mts', '.cts'],
    tsx: ['.tsx'],
    python: PYTHON_EXTENSIONS,
    swift: [SWIFT_EXTENSION],
    bash: ['.sh', '.bash', '.zsh', '.ksh', '.bats'],
};
export const GRAMMAR_FILE_EXTENSION = '.wasm';
export const GRAMMAR_NAMES = ['typescript', 'tsx', 'javascript', 'bash', 'python', 'swift', 'html', 'css'] as const;
export const PARSES_BETWEEN_TURNS = 50;
// V8's optimizing tier needs gigabytes of memory to compile the Swift grammar.
export const SWIFT_WASM_FLAGS = ['--no-wasm-tier-up', '--no-wasm-dynamic-tiering'] as const;
// Bun and Deno run a script as TypeScript. A file takes the grammar of the first tag here that it carries, so their
// runtime tags come before node, which a Bun or Deno script also carries.
export const TAG_GRAMMARS: Readonly<Record<string, (typeof GRAMMAR_NAMES)[number]>> = {
    shell: 'bash',
    python: 'python',
    [`${RUNTIME_TAG}bun`]: 'typescript',
    [`${RUNTIME_TAG}deno`]: 'typescript',
    node: 'javascript',
};

// plpgsql
export const ARRAY_DECLARATION = /(?:\bDECLARE|;)\s+[\w$]+\s+(?:CONSTANT\s+)?(?<type>[\w$]+\.[\w$]+)\s*\[\s*\]/giu;
export const ARRAY_PARSE_ERRORS = new Set([
    'PL/pgSQL functions cannot return type record[]',
    'record variable cannot be part of multiple-item INTO list',
]);
export const ARRAY_RETURN = /\bRETURNS\s+(?:SETOF\s+)?(?<type>[\w$]+\.[\w$]+)\s*\[\s*\]/giu;
export const ASSIGNMENT_TARGET = /^[^:=]*(?::=|=)/u;
// PERFORM runs a query and discards its rows. The parser hands its query back as SELECT, one character shorter.
export const DISCARDED_QUERY_SHIFT = 'PERFORM'.length - 'SELECT'.length;
// The keyword that turns an expression of a body into a statement that a SQL linter reads.
export const EXPRESSION_SELECT = 'SELECT ';
export const LIST_COMMA = /^\s*,\s*$/u;
export const NOT_WHITE_SPACE = /\S/u;
// How the PL/pgSQL parser reads the text of an expression.
export const PARSE_MODES = { query: 0, expression: 2 } as const;
export const PLPGSQL_DYNAMIC_FIELDS: Readonly<Record<string, string>> = {
    dynexecute: 'query',
    dynfors: 'query',
    return_query: 'dynquery',
    open: 'dynquery',
};
// The select list of these statements fills variables or the function result by position.
export const PLPGSQL_FILLING_KINDS: ReadonlySet<string> = new Set(['perform', 'fors', 'return_query']);
export const PLPGSQL_IMPLICIT_VARIABLES: ReadonlySet<string> = new Set(['found', 'sqlstate', 'sqlerrm']);
export const PLPGSQL_NUMBERED_READS = ['curvar', 'retvarno'] as const;
export const PLPGSQL_QUERY_FIELDS: Readonly<Record<string, string>> = {
    execsql: 'sqlstmt',
    perform: 'expr',
    return_query: 'query',
    fors: 'query',
};
export const PLPGSQL_STATEMENT_PREFIX = 'PLpgSQL_stmt_';
export const PLPGSQL_VARIABLE_KINDS: ReadonlySet<string> = new Set(['PLpgSQL_var', 'PLpgSQL_rec']);
export const QUERY_SPACE_RUN = / +/gu;
export const RECORD_TYPE_NAME = 'record';
// A character that no SQL holds, which marks the inside of a string or a comment.
export const TOKEN_INSIDE = '\u{0}';

// sql
export const ATOMIC_FRAME = /(?<![\w$])(?:BEGIN\s+ATOMIC|END)(?![\w$])/giu;
export const BODY_RETURN = /(?<![\w$])RETURN(?![\w$])/giu;
export const DOLLAR_TAG_BLOCKER = /[\p{L}\p{N}_$]/u;
export const IDENTIFIER_START = /[A-Za-z_]/u;
// Outside strings and comments, a Postgres operator is a run of operator characters.
export const POSTGRES_WORD =
    /[A-Za-z_\u{80}-\u{10FFFF}][\w$\u{80}-\u{10FFFF}]*|\$\d+|\d[\d_]*|[+*/<>=~!@#%^&|\u{60}?-]+|\S/gu;
export const WORD_CHARACTER = /\w/u;
