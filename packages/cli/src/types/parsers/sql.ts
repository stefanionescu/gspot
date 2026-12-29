import type { Node as SqlNode } from '@pgsql/types';
import type { TextRange } from '#cli/types/system.ts';

export type SqlReference = 'row' | 'parameter' | 'qualifier' | 'collation' | 'normalization';

export type PostgresToken = TextRange & { text: string; location: number };

export type SqlToken = {
    start: number;
    end: number;
    kind: 'block-comment' | 'line-comment' | 'dollar' | 'command' | 'variable' | 'other';
};

export type BlankedSql = { text: string; variables: TextRange[] };

export type SqlNodeFields = { [Variant in SqlNode as keyof Variant]: Variant[keyof Variant] };

export type SqlStatement<Kind extends keyof SqlNodeFields = keyof SqlNodeFields> = {
    [Name in Kind]: { kind: Name; fields: SqlNodeFields[Name]; start: number; end: number };
}[Kind];

export type SqlFile = {
    source: string;
    variables: TextRange[];
    statements: SqlStatement[];
    error: { text: string; line: number; column: number } | undefined;
};

// The line of a variable or statement counts from the line where the function body opens, as PL/pgSQL counts it.
export type PlpgsqlVariable = {
    name: string;
    line: number;
    constant: boolean;
    initial: string | undefined;
    cursor: string | undefined;
};

// The text of one expression of a statement, how the parser reads it (a query, an expression, or an assignment), and the
// line where its part of the statement starts.
type PlpgsqlSource = { assignment?: string; text: string; mode: number; line: number };

export type PlpgsqlCatch = { conditions: string[]; line: number; statements: PlpgsqlStatement[] };

export type StatementNode = { kind: string; fields: object };

export type PlpgsqlStatement = {
    kind: string;
    line: number;
    expressions: string[];
    sources: PlpgsqlSource[];
    targets: string[];
    query: string | undefined;
    dynamic: string | undefined;
    raiseLevel: number | undefined;
    stacked: boolean;
    children: PlpgsqlStatement[];
    blocks: PlpgsqlStatement[][];
    catches: PlpgsqlCatch[];
};

// The names are every parameter and variable of the function. The records are the variables of the generic RECORD
// type, whose fields take the names of the query that fills them.
export type PlpgsqlFunction = {
    variables: PlpgsqlVariable[];
    block?: PlpgsqlStatement;
    body: PlpgsqlStatement[];
    names: string[];
    records: string[];
};

// A statement that holds code in a body: a function, a procedure, or a DO block.
export type CodeBlock = SqlStatement<'CreateFunctionStmt'> | SqlStatement<'DoStmt'>;

export type StandardBody = SqlText & { opener: number; statements: number };

export type SqlText = { start: number; text: string };

// The parser rewrites PERFORM to SELECT. Search for the written keyword, then shift
// the query one character so its columns line up with the source.
export type QuerySource = PlpgsqlSource & {
    owner?: PlpgsqlStatement;
    variable?: string;
    names: ReadonlySet<string>;
    search: string;
    shift: number;
    positional: boolean;
};

// The file text, the body in it, and the body with the inside of each string and comment masked.
export type MaskedBody = { text: string; body: SqlText; masked: string };

// A query or an expression of a function body, written as SQL at its file offset. Its source is the range of the body
// that a SQL linter reads through it. A positional query assigns values to variables or the function result by
// position. A synthetic SELECT stands in for an expression or PERFORM. The blanked ranges hold omitted text such as
// an INTO target.
export type LintQuery = SqlText & {
    names: ReadonlySet<string>;
    source: TextRange;
    positional: boolean;
    synthetic: boolean;
    blanked: TextRange[];
};

export type MatchedToken = Omit<SqlToken, 'start'>;

export type RelationSources = {
    aliases: Map<string, SqlNodeFields['RangeVar']>;
    rows: Map<string, SqlNodeFields['RangeSubselect']>;
};

export type RelationScope = {
    outer: ReadonlySet<string>;
    visible: ReadonlySet<string>;
    tables: ReadonlySet<string>;
    aliases: ReadonlyMap<string, SqlNodeFields['RangeVar']>;
    rows: ReadonlyMap<string, SqlNodeFields['RangeSubselect']>;
};

export type QueryNode = { kind: string; fields: Record<string, unknown> };
export type QueryVisitor = (node: QueryNode, scope: RelationScope, parent: QueryNode | undefined) => void;
export type SqlEvent = 'INSERT' | 'UPDATE' | 'DELETE' | 'TRUNCATE';
export type SqlWrite = { event: SqlEvent; columns: string[]; unchanged: string[]; empty?: boolean };
export type SqlUse = { location: number; scope: RelationScope } & (
    | { kind: 'function' | 'procedure'; call: SqlNodeFields['FuncCall'] }
    | { kind: 'type'; type: SqlNodeFields['TypeName'] }
    | { kind: 'relation'; relation: SqlNodeFields['RangeVar']; write?: SqlWrite | undefined }
    | { kind: 'field'; names: string[] }
    | { kind: 'expression'; expression: SqlNodeFields['A_Expr'] }
);
export type SqlOrigin = { file: string; text: string; offset: number; via?: readonly string[] };
export type SqlCommand = { text: string; origin: (offset: number) => SqlOrigin };
export type SqlSource = SqlCommand & { offset: (location: number | undefined) => number };
export type SqlScalar = SqlCommand | { unknown: SqlOrigin };
export type SqlValue = SqlScalar | { elements: SqlScalar[]; lower: number } | null;
export type SqlValues = ReadonlyMap<string | SqlNodeFields['FuncCall'], SqlValue>;
export type PlpgsqlQuery = {
    statement?: PlpgsqlStatement | undefined;
    source: QuerySource;
    target?: string | undefined;
    query?: SqlText | undefined;
    guards: ReadonlyArray<{ statement: PlpgsqlStatement; branch: number | 'after' }>;
};
