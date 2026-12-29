import type { RuleExplanations } from '#cli/types/tools.ts';

// case lists
// The special variables of PL/pgSQL. The Postgres manual writes them in upper case, so SQLFluff accepts them in either
// case, in a function body and in the WHEN clause of a trigger alike.
const PLPGSQL_SPECIAL_NAMES = [
    'NEW',
    'OLD',
    'FOUND',
    'SQLERRM',
    'SQLSTATE',
    'TG_ARGV',
    'TG_EVENT',
    'TG_LEVEL',
    'TG_NAME',
    'TG_NARGS',
    'TG_OP',
    'TG_RELID',
    'TG_RELNAME',
    'TG_TABLE_NAME',
    'TG_TABLE_SCHEMA',
    'TG_TAG',
    'TG_WHEN',
] as const;
// SQLFluff reads these keywords before a bracket as function calls, so it asks for them in lower case and with no space
// before the bracket. sql/keywords checks their case and their space.
const SQLFLUFF_KEYWORD_CALLS = ['ANY', 'ARRAY', 'EXISTS', 'ALL', 'SOME', 'NOT', 'DISTINCT'] as const;

// generated config
// SQLFluff parses a `::` cast in most dialects, but several databases other than Postgres reject it, so only the
// Postgres dialects ask for it.
export const SQLFLUFF_POSTGRES_RULE_OPTIONS = {
    'convention.casting_style': { preferred_type_casting_style: 'shorthand' },
} as const;
export const SQLFLUFF_RULE_OPTIONS = {
    'capitalisation.keywords': { capitalisation_policy: 'upper' },
    'capitalisation.identifiers': {
        extended_capitalisation_policy: 'lower',
        ignore_words: PLPGSQL_SPECIAL_NAMES.join(','),
    },
    'capitalisation.functions': {
        extended_capitalisation_policy: 'lower',
        ignore_words: SQLFLUFF_KEYWORD_CALLS.join(','),
    },
    'capitalisation.literals': { capitalisation_policy: 'upper' },
    'capitalisation.types': { extended_capitalisation_policy: 'upper' },
    'convention.not_equal': { preferred_not_equal_style: 'ansi' },
    'ambiguous.column_references': { group_by_and_order_by_style: 'explicit' },
} as const;
export const SQL_FILES = ['**/*.sql', '**/*.pgsql', '**/*.psql'] as const;
export const SQL_TAG = 'sql';

// keywords check
// The space between each keyword and the bracket after it. ARRAY takes none, as the Postgres manual writes it.
export const BRACKET_GAPS: Readonly<Record<string, string>> = { ARRAY: '' };
// The built-in types that a DECLARE section names with one word, or with the words of a longer name.
export const BUILT_IN_TYPES: ReadonlySet<string> = new Set([
    'bigint',
    'bigserial',
    'bit',
    'bool',
    'boolean',
    'bytea',
    'char',
    'character',
    'cidr',
    'date',
    'decimal',
    'double',
    'float',
    'float4',
    'float8',
    'inet',
    'int',
    'int2',
    'int4',
    'int8',
    'integer',
    'interval',
    'json',
    'jsonb',
    'numeric',
    'oid',
    'precision',
    'real',
    'record',
    'refcursor',
    'regclass',
    'serial',
    'smallint',
    'text',
    'time',
    'timestamp',
    'timestamptz',
    'timetz',
    'uuid',
    'varchar',
    'varying',
    'void',
    'xml',
    'zone',
]);
export const KEYWORD_CALL = new RegExp(String.raw`(?<![\w$.])(${SQLFLUFF_KEYWORD_CALLS.join('|')})(\s*)\(`, 'giu');
export const KEYWORD_DIALECT_NOTE = 'This check reads only Postgres SQL, and sql.dialect names another dialect.';
export const KEYWORD_MESSAGES = {
    bracket: 'Write one space between this keyword and its bracket, and none after ARRAY.',
    case: 'Write this keyword in upper case.',
    name: 'Write this PL/pgSQL name in upper case or in lower case, not in both.',
    type: 'Write this type in upper case.',
} as const;
export const KEYWORD_RULES = {
    bracket: 'keyword-bracket',
    case: 'keyword-case',
    name: 'special-name',
    type: 'type-case',
} as const;
export const KEYWORD_EXPLANATIONS = {
    [KEYWORD_RULES.case]: {
        description:
            'A keyword that SQLFluff does not read as one stands in upper case: `ANY`, `ALL`, `SOME`, `EXISTS`, `NOT`, `DISTINCT`, and `ARRAY` before a bracket, and the keywords of PL/pgSQL in a function body, such as `BEGIN`, `IF`, `INTO`, `PERFORM`, and `RETURN`.',
        why: 'SQLFluff reads the first group as function calls and does not read PL/pgSQL, so its keyword rule passes them in any case.',
        fix: 'Run `gspot check --fix`, which writes the keyword in upper case.',
        example: '`begin`, `if v_id is null then`, and `x = any (p_ids)` each report `keyword-case`.',
    },
    [KEYWORD_RULES.bracket]: {
        description:
            'One space stands between `ANY`, `ALL`, `SOME`, `EXISTS`, `NOT`, or `DISTINCT` and the bracket after it, and none between `ARRAY` and its bracket.',
        why: 'SQLFluff reads these keywords as function calls, so gspot drops its spacing findings on them and checks the space itself.',
        fix: 'Run `gspot check --fix`, which writes the space.',
        example: '`x = ANY(p_ids)` and `ARRAY (SELECT 1)` each report `keyword-bracket`.',
    },
    [KEYWORD_RULES.name]: {
        description:
            'A PL/pgSQL name, `NEW`, `OLD`, `FOUND`, `SQLERRM`, `SQLSTATE`, or a `TG_` name, stands in upper case or in lower case.',
        why: 'The Postgres manual writes these names in upper case and identifiers are lower case, so both read well, and a mix of the two does not.',
        fix: 'Run `gspot check --fix`, which writes the name in upper case.',
        example: '`New.id` and `Tg_Op` each report `special-name`.',
    },
    [KEYWORD_RULES.type]: {
        description: 'A built-in type in the declarations of a PL/pgSQL body stands in upper case.',
        why: 'SQLFluff does not read a DECLARE section, so its type rule never sees these types.',
        fix: 'Run `gspot check --fix`, which writes the type in upper case.',
        example: '`v_id uuid;` reports `type-case`.',
    },
} as const satisfies RuleExplanations;
// The keywords of PL/pgSQL, from the keyword lists of Postgres, with OTHERS and the two boolean literals. SQLSTATE is
// left out, as it is also the name of a variable.
export const PLPGSQL_KEYWORDS: ReadonlySet<string> = new Set([
    'absolute',
    'alias',
    'all',
    'and',
    'array',
    'assert',
    'backward',
    'begin',
    'by',
    'call',
    'case',
    'chain',
    'close',
    'collate',
    'column',
    'column_name',
    'commit',
    'constant',
    'constraint',
    'constraint_name',
    'continue',
    'current',
    'cursor',
    'datatype',
    'debug',
    'declare',
    'default',
    'detail',
    'diagnostics',
    'do',
    'dump',
    'else',
    'elseif',
    'elsif',
    'end',
    'errcode',
    'error',
    'exception',
    'execute',
    'exit',
    'false',
    'fetch',
    'first',
    'for',
    'foreach',
    'forward',
    'from',
    'get',
    'hint',
    'if',
    'import',
    'in',
    'info',
    'insert',
    'into',
    'is',
    'last',
    'log',
    'loop',
    'merge',
    'message',
    'message_text',
    'move',
    'next',
    'no',
    'not',
    'notice',
    'null',
    'open',
    'option',
    'or',
    'others',
    'perform',
    'pg_context',
    'pg_datatype_name',
    'pg_exception_context',
    'pg_exception_detail',
    'pg_exception_hint',
    'pg_routine_oid',
    'print_strict_params',
    'prior',
    'query',
    'raise',
    'relative',
    'return',
    'returned_sqlstate',
    'reverse',
    'rollback',
    'row_count',
    'rowtype',
    'schema',
    'schema_name',
    'scroll',
    'slice',
    'stacked',
    'strict',
    'table',
    'table_name',
    'then',
    'to',
    'true',
    'type',
    'use_column',
    'use_variable',
    'using',
    'variable_conflict',
    'warning',
    'when',
    'while',
]);
export const SPECIAL_NAME = new RegExp(
    String.raw`(?<![\w$.])(?:${PLPGSQL_SPECIAL_NAMES.filter((name) => !name.startsWith('TG_')).join('|')}|TG_\w+)(?![\w$])`,
    'giu',
);

// postgres copies
const OPERATOR_SCHEMA = /^(?:[A-Za-z_\u{80}-\u{10FFFF}][\w$\u{80}-\u{10FFFF}]*|"(?:[^"]|"")+")$/u;
const POSTGRES_OPERATOR = /^[+*/<>=~!@#%^&|\u{60}?-]+$/u;
export const QUALIFIED_OPERATOR = ['(', OPERATOR_SCHEMA, '.', POSTGRES_OPERATOR, ')'] as const;
export const SAVEPOINT_KINDS = new Set(['TRANS_STMT_SAVEPOINT', 'TRANS_STMT_ROLLBACK_TO', 'TRANS_STMT_RELEASE']);
export const SAVEPOINT_WORDS = new Set(['ROLLBACK', 'SAVEPOINT', 'RELEASE']);
export const SQL_COPY_WORD = /SELECT \d+|\$\d+|OPERATOR \(g\d*\.=\)/gu;
export const SQL_LINE_BREAK = /\r?\n/gu;
export const SQL_FIX_REFUSAL = 'SQLFluff changed protected SQL or introduced a finding. The file remains unchanged.';

// sqlfluff check
// The words that may stand between the start of a join and its ROWS FROM, where SQLFluff anchors AM08.
// The alias that ends a column of a select list.
export const COLUMN_ALIAS = /\bAS\s+\w+\s*$/iu;
// The comma or the FROM that ends a column of a select list. The FROM of IS DISTINCT FROM ends none.
export const COLUMN_END = /,|(?<!\bdistinct\s)\bfrom\b/giu;
export const JOIN_LEAD = /^(?:(?:LEFT|RIGHT|FULL|INNER|CROSS|OUTER|NATURAL)\s+)*JOIN\s+(?:LATERAL\s+)?$/iu;
export const KEYWORD_CALL_END = new RegExp(String.raw`\b(?:${SQLFLUFF_KEYWORD_CALLS.join('|')})\s*$`, 'iu');
export const LATERAL_WORD = /^LATERAL\b/iu;
export const OPENING_BRACKET_NEXT = /^\s*\(/u;
// The select list of an INSERT fills the columns of its table by position.
export const POSITIONAL_INSERT = /\bINSERT\s+INTO\b/iu;
// A branch after a set operation takes its column names from the first branch.
export const POSITIONAL_SET_BRANCH = /\b(?:UNION|INTERSECT|EXCEPT)(?:\s+(?:ALL|DISTINCT))?\s*$/iu;
// A name in front of a dot: an alias, a table, or a schema that a query reads a column or a table of.
export const QUALIFIER = /(?<![\w.])(\w+)\./gu;
// SQLFluff's Postgres dialect cannot parse ROWS FROM: it reads ROWS as a table, and the alias after the brackets as
// a table it cannot find.
export const ROWS_FROM = /\bROWS\s+FROM\s*\(/giu;
export const ROWS_FROM_ALIAS = /^\s*(?:WITH\s+ORDINALITY\s+)?(?:AS\s+)?(\w+)/iu;
// The rules that SQLFluff anchors on the word ROWS, which it reads as a table that nothing joins or reads.
export const ROWS_FROM_TABLE_RULES: ReadonlySet<string> = new Set(['CP02', 'ST11']);
export const SELECT_LIST_END = /\bfrom\b/giu;
export const SELECT_LIST_START = /\bselect\b/giu;
export const SQLFLUFF_ALIAS_RULE = 'AL03';
// The body copy leaves gaps outside queries. Its indentation follows PL/pgSQL blocks.
export const SQLFLUFF_BODY_RULES_OFF: ReadonlySet<string> = new Set(['LT02', 'LT12', 'LT13', 'LT15']);
export const SQLFLUFF_CHECK = 'sql/sqlfluff';
export const SQLFLUFF_CONSISTENCY_RULE = 'RF03';
export const SQLFLUFF_COLUMN_RULES = new Set(['RF02', SQLFLUFF_CONSISTENCY_RULE]);
export const SQLFLUFF_CONSISTENCY_ARGUMENTS = ['--rules', SQLFLUFF_CONSISTENCY_RULE] as const;
export const SQLFLUFF_EXCLUDE_FLAG = '--exclude-rules';
// The run on the copy of function bodies drops parse errors: Postgres checks the syntax of a body when the migration
// runs.
export const SQLFLUFF_IGNORE_PARSING_ARGUMENTS = ['--ignore', 'parsing'] as const;
export const SQLFLUFF_JOIN_RULE = 'AM08';
// These rules read the names of the columns of a select list, which a positional list does not give.
export const SQLFLUFF_NAME_RULES: ReadonlySet<string> = new Set([SQLFLUFF_ALIAS_RULE, 'AL08']);
export const SQLFLUFF_OFFSET_RULE = 'AM09';
export const SQLFLUFF_PARSE_RULE = 'PRS';
export const SQLFLUFF_REFERENCE_RULE = 'RF01';
// These rules read the names and the count of the columns of a select list. A query that fills PL/pgSQL variables or
// the function result by position needs neither.
export const SQLFLUFF_SELECT_RULES: ReadonlySet<string> = new Set(['AM04', ...SQLFLUFF_NAME_RULES]);
export const SQLFLUFF_SPACE_RULE = 'LT01';
export const SQLFLUFF_SPACING_RULES: ReadonlySet<string> = new Set([SQLFLUFF_SPACE_RULE, 'LT06']);
export const SQLFLUFF_SUBQUERY_RULE = 'ST05';
// The rule that asks for each target of a select list on its own line.
export const SQLFLUFF_TARGETS_RULE = 'LT09';
// SQLFluff's CP05 asks for upper case in a type name. A type behind a schema is the name of a type of the user.
export const SQLFLUFF_TYPE_RULE = 'CP05';
