import type { Session } from '#cli/types/tools.ts';
import type { TextRange } from '#cli/types/system.ts';
import type { LayoutEdit } from '#cli/types/configurations/shared.ts';
import type { MIGRATION_SECTIONS } from '#cli/config/configurations/postgres/sections.ts';
import type { CheckCode, CheckSession, CheckFinding, BuiltInCheck } from '#cli/types/engine.ts';
import type { STATEMENT_CLAUSES } from '#cli/config/configurations/postgres/statement-layout.ts';
import type { Node, RenameStmt, Constraint, AlterTableCmd, AlterObjectSchemaStmt } from '@pgsql/types';

import type {
    SqlFile,
    SqlToken,
    SqlStatement,
    StandardBody,
    BodyStatement,
    SqlNodeFields,
    PlpgsqlFunction,
} from '#cli/types/parsers.ts';

export type StatementApplier<Kind extends keyof SqlNodeFields> = (
    statement: SqlStatement<Kind>,
    state: SchemaState,
    migration: Migration,
) => void;

export type SchemaAlterations = Partial<
    Record<NonNullable<AlterTableCmd['subtype']>, (state: SchemaState, at: Location, command: AlterTableCmd) => void>
>;

// What an ALTER FUNCTION that renames a function, or moves it to another schema, names.
export type FunctionMove = Pick<RenameStmt, 'object' | 'newname'> & Pick<AlterObjectSchemaStmt, 'object' | 'newschema'>;

export type Migration = {
    error?: NonNullable<SqlFile['error']>;
    path: string;
    name: string;
    version: string;
    text: string;
    // The text that the parser read, with the psql syntax blanked. The locations of the parse tree count its bytes.
    source: string;
    statements: SqlStatement[];
};

export type TableIndex = { columns: string[]; unique: boolean };

// The expression inside a COLLATE, a cast, or a CASE, and the name that a cast or a CASE gives an index column when that
// expression names nothing.
export type UnwrappedExpression = { inner: Node | undefined; name: string | undefined };

export type ForeignKey = MigrationStatement & { table: string; columns: string[]; referencedTable: string };

export type RenamedDeclaration =
    | { kind: 'policy'; policy: SqlNodeFields['CreatePolicyStmt'] }
    | { kind: 'constraint'; table: string; name: string; type: string }
    | { kind: 'index'; table: string; name: string; unique: boolean };

type MutableSchema = {
    renames: Map<Migration, Map<SqlStatement, RenamedDeclaration>>;
    issues: CheckFinding[];
    tables: Map<string, MigrationStatement>;
    secured: Set<string>;
    unprotectedViews: Map<string, MigrationStatement>;
    foreignKeys: ForeignKey[];
    indexed: Map<string, TableIndex[]>;
    policies: Map<string, Map<string, DatabasePolicy>>;
    functions: Map<string, DatabaseFunction>;
    // The column names of each table in their order, as its statements name them. A table made with LIKE has none.
    columns: Map<string, string[]>;
    // Each CREATE OR REPLACE of a function or procedure that no CREATE before it left in place, such as one that only an
    // ALTER FUNCTION names.
    newReplacements: MigrationStatement[];
};

export type Schema = {
    readonly [Key in keyof MutableSchema]: MutableSchema[Key] extends Map<infer Name, infer Value>
        ? ReadonlyMap<Name, Readonly<Value>>
        : MutableSchema[Key] extends Set<infer Value>
          ? ReadonlySet<Value>
          : Readonly<MutableSchema[Key]>;
};

// Postgres gives PUBLIC the EXECUTE privilege on a new function unless the global default privileges revoke it. A
// default privilege for one schema can only add to the global defaults.
type PublicCallDefaults = { global: boolean; schemas: Set<string> };

// An unknown session role is distinct from every role a migration names.
export type DatabaseRole = { session: string | undefined; current: string | undefined };

export type SchemaState = Pick<
    MutableSchema,
    | 'renames'
    | 'issues'
    | 'tables'
    | 'secured'
    | 'unprotectedViews'
    | 'policies'
    | 'functions'
    | 'columns'
    | 'newReplacements'
> & {
    constraints: Map<string, Map<string, string>>;
    indexes: Array<TableIndex & { partial?: boolean; schema: string; table: string; name: string; constraint: string }>;
    foreignKeys: Map<string, Map<string, ForeignKey>>;
    publicCallDefaults: Map<string | undefined, PublicCallDefaults>;
    role: DatabaseRole;
    sessionRole: DatabaseRole | undefined;
};

export type MigrationTransaction = {
    start: number;
    savepoints: Array<{ name: string; start: number }>;
};

export type Location = { migration: Migration; statement: SqlStatement; table: string };

export type MigrationSession = Session & Pick<CheckSession, 'selection'>;

export type MigrationSnapshot = { bytes?: Array<Buffer | undefined>; read?: Promise<MigrationRead> };

export type MigrationCheck = Pick<CheckCode, 'explanations' | 'fingerprint' | 'fix'> & {
    check: (...args: Parameters<BuiltInCheck>) => Promise<CheckFinding[]>;
};

export type MigrationRead = { migrations: Migration[]; findings: CheckFinding[] };

export type MigrationStatement = { migration: Migration; statement: SqlStatement };

// A constraint that a statement writes, with the name of its column when the statement writes it in a column.
export type WrittenConstraint = { node: Constraint; column?: string };

// The name of a constraint or an index that a statement creates, with what the check reads beside it: the rule that
// covers the name, the word for the object in a message, the name as Postgres keeps it, its template, and where a
// constraint starts, in bytes of the parsed text. The template holds the text before and after the subject of the name,
// or the whole name when the name takes no subject. An index starts at its statement.
export type CheckedName = {
    rule: string;
    noun: string;
    name: string;
    template: [string] | [string, string];
    location: number | undefined;
};

type FunctionGrant = MigrationStatement & { role: string };

// The fields of a policy after each ALTER POLICY. Each part that a rule reads keeps the last statement that set it: the
// roles, the USING expression, and the WITH CHECK expression.
export type DatabasePolicy = SqlNodeFields['CreatePolicyStmt'] & {
    sources: Record<'roles' | 'qual' | 'with_check', MigrationStatement>;
};

// The statement is the last one that changed the security or the search path, and the definition is the last CREATE.
// The settings hold the values of each SET clause by setting name. A `SET ... FROM CURRENT` keeps no value: it copies
// the value of the session that runs the migration.
export type DatabaseFunction = MigrationStatement & {
    schema: string;
    name: string;
    // The argument types of the function, as its key spells them.
    argumentTypes: string[];
    definer: boolean;
    settings: Map<string, string[] | undefined>;
    volatility: string | undefined;
    strict: boolean;
    trigger: boolean;
    procedure: boolean;
    definition: { migration: Migration; statement: SqlStatement<'CreateFunctionStmt'> } | undefined;
    callableByPublic: boolean;
    creator: string | undefined;
    uncertainAccess: boolean;
    grants: FunctionGrant[];
};

// What the search_path of a function names: no value, a value that FROM CURRENT copies, `public` or `"$user"`, another
// schema, or nothing but `''`, `pg_catalog`, and `pg_temp`.
export type SearchPathKind = 'missing' | 'unknown' | 'exposed' | 'extra' | 'safe';

// The key is the one that the schema replay gives the function, which its findings give as their fingerprint. The first
// line is the file line where the body opens; PL/pgSQL counts the lines of a body from it.
export type FunctionBody = {
    trigger: boolean;
    key: string;
    migration: Migration;
    statement: SqlStatement<'CreateFunctionStmt'>;
    language: string | undefined;
    body: BodyStatement | undefined;
    firstLine: number;
    plpgsql: PlpgsqlFunction | undefined;
    inputs: string[];
    standard: StandardBody | undefined;
    codeLines: number;
};

export type ShapeContext = { entry: FunctionBody; parsed: PlpgsqlFunction; texts: string[] };

export type FunctionDefinition = NonNullable<DatabaseFunction['definition']>;

type MigrationSectionName = (typeof MIGRATION_SECTIONS)[number];

export type Sections = readonly MigrationSectionName[] | undefined;

export type OuterComment = { start: number; end: number; text: string };

// A banner is the comment lines between two lines of `=` signs. The line is the line of its first title.
export type MigrationBanner = { start: number; line: number; titles: string[]; valid: boolean; header: boolean };

export type MigrationSection = {
    name: MigrationSectionName;
    topic: string | undefined;
    banner: MigrationBanner;
    statements: SqlStatement[];
};

// The preamble holds the statements above the first section banner. A statement under a banner that names no section
// sits in no section.
export type MigrationLayout = { banners: MigrationBanner[]; sections: MigrationSection[]; preamble: SqlStatement[] };

export type StatementClauses = (typeof STATEMENT_CLAUSES)[string];

// The print width of SQL files, and the text of one indent step.
export type LayoutFormat = { width: number; unit: string };

// A finding of a layout check: an edit, or a fault at a range of the migration text that no edit fixes.
export type PostgresLayoutFinding = Omit<LayoutEdit, 'form'> & Partial<Pick<LayoutEdit, 'form'>>;

// How the guard of a layout fix compares the statements before and after: in the same order, in any order, or in the
// same order with the line comments and the layout of the bodies of functions and DO blocks left out.
export type RewriteCompare = 'same' | 'reordered' | 'bodies';

export type TableCalls = { qualified: Set<string>; bare: Set<string> };

export type CheckFunction = { statement: SqlStatement; qualified: string; name: string };

// The tables in the order that the migration creates them, the furthest of them that the policies of each role list
// have reached, and whether a policy has come yet.
export type SecurityOrder = { order: string[]; reached: Map<string, number>; isAfterPolicy: boolean };

// A grant on several objects, split at its object list: the text through ON and the kind, the targets, and the rest.
export type SplitGrant = { head: string; targets: string[]; tail: string };

// A range of the migration text that list-layout searches for lists: where it starts, its source, the SQL tokens of the
// source, and the source with each token blank.
export type SearchedText = { start: number; source: string; tokens: SqlToken[]; masked: string };

// The offsets of a list point into the migration text: its parentheses, and the ranges of each entry without spaces. An
// entry stands on a line of its own when the list breaks: a column or a parameter, or a key and its value in a JSON
// object call.
export type SqlList = { open: number; close: number; entries: TextRange[][] };

// The lines that hold the lists of a statement, written in their forms, and where each list stands in them, each outer
// list before the lists inside it.
export type WrittenLists = { written: string; spans: Map<SqlList, TextRange> };

// A CHECK of a statement: the offsets in the migration text where it starts, where its bracket opens, and where it
// closes.
export type CheckConstraint = { start: number; open: number; close: number };

// The VALUES of an INSERT, as offsets in its statement: the word VALUES, and the values of each row.
export type InsertedRows = { at: number; rows: TextRange[][]; end: number };

// An entry of a CREATE TABLE, as offsets in its statement, with its node in the parse tree: a column, a table constraint,
// or a LIKE.
export type TableEntry = TextRange & { node: Node };

// A clause of a function header, as offsets in its statement, named by its option in the parse tree, or returns.
type FunctionClause = TextRange & { name: string };

// The header of a function or a procedure, as offsets in its statement: the statement with the text inside its brackets,
// the strings of AS, and the SQL-standard body masked, the bracket that closes the parameters, the clauses in the order
// written, and where the SQL-standard body starts, which is the end of a statement without one.
export type FunctionHeader = { masked: string; close: number; clauses: FunctionClause[]; standardBody: number };

// A line of a migration: its offsets without the line break, its text, and the line break after it.
export type SourceLine = { start: number; end: number; text: string; lineBreak: string };

// A comment on a line of its own: its line, its indent, the white space after `--` that COMMENT_GAP matches, the text
// after it, and whether it sits in the body of a function or a DO block. A banner line is no comment here.
export type CommentLine = { line: SourceLine; indent: string; gap: string; text: string; isBody: boolean };

// The comment lines of one paragraph, and the marker of the list item that the paragraph holds, if any.
export type Paragraph = { lines: CommentLine[]; marker: string };
