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
// The PL/pgSQL parser turns each simple CASE label into a test of a synthetic variable.
export const PLPGSQL_CASE_LABEL = /^"__Case__Variable_\d+__" IN \((?<label>[\s\S]+)\)$/u;
export const PLPGSQL_DYNAMIC_FIELDS: Readonly<Record<string, string>> = {
    dynexecute: 'query',
    dynfors: 'query',
    return_query: 'dynquery',
    open: 'dynquery',
};
// The select list of these statements fills variables or the function result by position.
export const PLPGSQL_POSITIONAL_KINDS: ReadonlySet<string> = new Set(['perform', 'fors', 'return_query']);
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
export const CALL_NODES: Readonly<Record<string, 'function' | 'procedure'>> = {
    FuncCall: 'function',
    funccall: 'procedure',
};
export const DOLLAR_TAG_BLOCKER = /[\p{L}\p{N}_$]/u;
export const IDENTIFIER_START = /[A-Za-z_]/u;
// Outside strings and comments, a PostgreSQL operator is a run of operator characters.
export const POSTGRES_WORD =
    /[A-Za-z_\u{80}-\u{10FFFF}][\w$\u{80}-\u{10FFFF}]*|\$\d+|\d[\d_]*|[+*/<>=~!@#%^&|\u{60}?-]+|\S/gu;
export const SQL_QUOTE_FUNCTIONS = new Set(['quote_ident', 'quote_literal', 'quote_nullable']);
export const RANGE_CHILDREN = new Set(['JoinExpr', 'larg', 'rarg']);
export const RELATION_NODES = new Set(['RangeVar', 'relation', 'pktable', 'table', 'sequence']);
export const TYPE_NODES = new Set(['TypeName', 'typeName', 'argType', 'returnType']);
export const WRITE_EVENTS: Readonly<Record<string, 'INSERT' | 'UPDATE' | 'DELETE' | 'TRUNCATE'>> = {
    InsertStmt: 'INSERT',
    UpdateStmt: 'UPDATE',
    DeleteStmt: 'DELETE',
    TruncateStmt: 'TRUNCATE',
};
export const SQL_ESCAPES = /^\\(?:[0-7]{1,3}|x[\dA-Fa-f]{1,2}|u[\dA-Fa-f]{4}|U[\dA-Fa-f]{8}|.)/u;
export const SQL_FORMAT_FIELD = /%(?:%|(?:(?<position>\d+)\$)?(?<type>[sIL]))/gu;
export const WORD_CHARACTER = /\w/u;
