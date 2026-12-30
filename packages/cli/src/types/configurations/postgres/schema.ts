import type { Session } from '#cli/types/tools.ts';
import type { CheckCode, CheckSession, CheckFinding, BuiltInCheck } from '#cli/types/engine.ts';
import type { Node, RenameStmt, Constraint, AlterTableCmd, AlterObjectSchemaStmt } from '@pgsql/types';

import type {
    SqlFile,
    SqlText,
    SqlStatement,
    StandardBody,
    SqlNodeFields,
    PlpgsqlFunction,
} from '#cli/types/parsers/sql.ts';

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

// PostgreSQL gives PUBLIC the EXECUTE privilege on a new function unless the global default privileges revoke it. A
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
    check: (...callArguments: Parameters<BuiltInCheck>) => Promise<CheckFinding[]>;
};

export type MigrationIssue = { reporter: string; reason: string; findings: CheckFinding[] };

export type MigrationRead = { migrations: Migration[]; findings: CheckFinding[]; order: CheckFinding[] };

export type MigrationStatement = { migration: Migration; statement: SqlStatement };

// A constraint that a statement writes, with the name of its column when the statement writes it in a column.
export type WrittenConstraint = { node: Constraint; column?: string };

// The name of a constraint or an index that a statement creates, with what the check reads beside it: the rule that
// covers the name, the word for the object in a message, the name as PostgreSQL keeps it, its template, and where a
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
    body: SqlText | undefined;
    firstLine: number;
    plpgsql: PlpgsqlFunction | undefined;
    inputs: string[];
    standard: StandardBody | undefined;
    codeLines: number;
};

export type ShapeContext = { entry: FunctionBody; parsed: PlpgsqlFunction; texts: string[] };

export type FunctionDefinition = NonNullable<DatabaseFunction['definition']>;
