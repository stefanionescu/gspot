import type { TextRange } from '#cli/types/system.ts';
import type { GrantStmt, AlterTableCmd } from '@pgsql/types';
import type { CheckFinding } from '#cli/types/engine/run.ts';
import type { POLICY_CLAUSES } from '#cli/config/configurations/postgres/schema.ts';
import type { STATEMENT_CLAUSES } from '#cli/config/configurations/postgres/layout.ts';
import type { MIGRATION_SECTIONS } from '#cli/config/configurations/postgres/sections.ts';
import type { SqlFile, SqlStatement, BodyStatement, SqlNodeFields, PlpgsqlFunction } from '#cli/types/parsers.ts';

export type SourceStatement = { path: string; offset: number; text: string };

export type StatementApplier<Kind extends keyof SqlNodeFields> = (
    statement: SqlStatement<Kind>,
    state: SchemaState,
    migration: Migration,
) => void;

export type SchemaAlterations = Partial<
    Record<NonNullable<AlterTableCmd['subtype']>, (state: SchemaState, at: Location, command: AlterTableCmd) => void>
>;

export type Migration = {
    error?: NonNullable<SqlFile['error']>;
    path: string;
    name: string;
    version: string;
    text: string;
    statements: SqlStatement[];
};

// The not-null columns are those that the predicate of a partial index tests with IS NOT NULL. A full index has none.
export type TableIndex = { columns: string[]; notNull: string[]; unique: boolean };

// A foreign key that names no referenced columns references the primary key of the referenced table.
export type ForeignKey = SourceStatement & {
    table: string;
    columns: string[];
    referencedTable: string;
    referencedColumns: string[];
};

export type Schema = {
    tables: Map<string, SourceStatement>;
    secured: Set<string>;
    unprotectedViews: Map<string, SourceStatement>;
    foreignKeys: Array<ForeignKey & { name: string }>;
    indexed: Map<string, TableIndex[]>;
    policies: Map<string, Map<string, DatabasePolicy>>;
    functions: Map<string, DatabaseFunction>;
    // The column names of each table in their order, as its statements name them. A table made with LIKE has none.
    columns: Map<string, string[]>;
    // The GRANT ALL statements that still hold, by object and then by role, where PUBLIC is its role type. The key of an
    // object in a schema starts with the schema and a dot: a relation is its qualified name, a function adds its
    // argument types, a type adds its kind, and the objects that a grant on all of them or a default privilege reach add
    // their kind. A default privilege keys one schema and one role, as Postgres keeps them. The key of an object outside
    // a schema, and of a default privilege for every schema, starts with its kind.
    grantAllStatements: Map<string, Map<string, MigrationStatement>>;
};

// Postgres gives PUBLIC the EXECUTE privilege on a new function unless the global default privileges revoke it. A
// default privilege for one schema can only add to the global defaults.
type PublicCallDefaults = { global: boolean; schemas: Set<string> };

export type SchemaState = Pick<
    Schema,
    'tables' | 'secured' | 'unprotectedViews' | 'policies' | 'functions' | 'columns' | 'grantAllStatements'
> & {
    // The included columns are those of an INCLUDE clause. Dropping one drops the index, but no lookup can use them.
    indexes: Array<
        TableIndex & {
            schema: string | undefined;
            table: string;
            name: string;
            constraint: string;
            primary: boolean;
            included: string[];
        }
    >;
    constraints: Map<string, Map<string, ForeignKey>>;
    publicCallDefaults: PublicCallDefaults;
    // The sequences that the migrations create, by qualified name, with the column that owns each one.
    sequences: Map<string, SequenceOwner | undefined>;
};

// The column that owns a sequence. Postgres drops the sequence with the column and moves it with the table to another
// schema. Dropping the identity of a column drops its identity sequence.
export type SequenceOwner = { table: string; column: string; identity: boolean };

export type Location = { migration: Migration; statement: SqlStatement; table: string };

export type MigrationRead = { migrations: Migration[]; findings: CheckFinding[] };

export type MigrationStatement = { migration: Migration; statement: SqlStatement };

// A GRANT or a REVOKE, and the keys of the objects that it names.
export type GrantTargets = { grant: GrantStmt; targets: string[] };

type FunctionGrant = MigrationStatement & { role: string };

// The fields of a policy after each ALTER POLICY. Each part that a rule reads keeps the last statement that set it: the
// roles, the USING expression, and the WITH CHECK expression.
export type DatabasePolicy = SqlNodeFields['CreatePolicyStmt'] & {
    sources: Record<(typeof POLICY_CLAUSES)[number], MigrationStatement>;
};

// The statement is the last one that changed the security or the search path, and the definition is the last CREATE.
// The settings hold the values of each SET clause by setting name. A `SET ... FROM CURRENT` keeps no value: it copies
// the value of the session that runs the migration.
export type DatabaseFunction = MigrationStatement & {
    schema: string;
    name: string;
    definer: boolean;
    settings: Map<string, string[] | undefined>;
    volatility: string | undefined;
    strict: boolean;
    trigger: boolean;
    definition: { migration: Migration; statement: SqlStatement<'CreateFunctionStmt'> } | undefined;
    callableByPublic: boolean;
    grants: FunctionGrant[];
};

// What the search_path of a function names: no value, a value that FROM CURRENT copies, `public` or `"$user"`, another
// schema, or nothing but `''`, `pg_catalog`, and `pg_temp`.
export type SearchPathKind = 'missing' | 'unknown' | 'exposed' | 'extra' | 'safe';

// The first line is the file line where the body opens; PL/pgSQL counts the lines of a body from it.
export type FunctionBody = Pick<DatabaseFunction, 'name' | 'trigger' | 'grants'> & {
    migration: Migration;
    statement: SqlStatement<'CreateFunctionStmt'>;
    language: string | undefined;
    body: BodyStatement | undefined;
    firstLine: number;
    plpgsql: PlpgsqlFunction | undefined;
    inputs: string[];
    codeLines: number;
};

export type MigrationSectionName = (typeof MIGRATION_SECTIONS)[number];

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

// A change that a layout fix makes: the rule it serves, its message, the range of the migration text that it replaces,
// and the text that it writes there.
export type LayoutEdit = { rule: string; message: string; range: TextRange; form: string };

// A finding of a layout check: an edit, or a fault at a range of the migration text that no edit fixes.
export type LayoutFinding = Omit<LayoutEdit, 'form'> & Partial<Pick<LayoutEdit, 'form'>>;

// How the guard of a layout fix compares the statements before and after: in the same order, in any order, or in the
// same order with the line comments and the white space of the bodies of functions and DO blocks left out.
export type RewriteCompare = 'same' | 'reordered' | 'comments';
