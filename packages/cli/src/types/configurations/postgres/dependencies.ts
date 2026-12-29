import type { z } from 'zod';
import type { Node } from '@pgsql/types';
import type { Scope } from '#cli/types/settings.ts';
import type { CheckFinding, CheckSession } from '#cli/types/engine.ts';
import type { sqlTestRunSchema } from '#cli/schemas/settings/tables.ts';
import type { KeyPath, TomlSyntax } from '#cli/types/parsers/formats.ts';
import type { DatabaseRole, MigrationSession } from '#cli/types/configurations/postgres/schema.ts';

import type {
    SqlEvent,
    SqlValue,
    SqlWrite,
    SqlOrigin,
    SqlSource,
    CodeBlock,
    SqlCommand,
    PlpgsqlQuery,
    SqlStatement,
    StandardBody,
    SqlNodeFields,
    PlpgsqlFunction,
} from '#cli/types/parsers/sql.ts';

export type SqlTestRun = z.infer<typeof sqlTestRunSchema>;

// Object IDs survive a move. A second CREATE after a DROP has a different ID.
export type SqlParameter = { name: string | undefined; type: string; optional: boolean; variadic: boolean };
export type SqlArgument = {
    name?: string | undefined;
    type: string;
    node?: Node | undefined;
    variadic?: boolean | undefined;
};
type SqlKind = 'relation' | 'function' | 'procedure' | 'type' | 'schema' | 'extension' | 'sequence';
export type CreatedTarget = { kind: SqlKind; name: string };
export type SqlDeclaration = CreatedTarget & {
    id: number;
    schema: string;
    origin: SqlOrigin;
    parameters: SqlParameter[];
    primary?: string[] | undefined;
    fields: ReadonlyMap<string, string> | undefined;
    returns?: string | undefined;
    body?: RoutineBody | undefined;
    creator?: string | undefined;
    access: ReadonlyMap<string, boolean>;
    accessSite?: SqlOrigin | undefined;
    search?: string[] | null | undefined;
};
export type ScoredRoutine = { score: number; declaration?: SqlDeclaration };
export type RoutineBody = {
    block: CodeBlock;
    source: SqlSource;
    queries: RoutineQuery[];
    parsed?: PlpgsqlFunction | undefined;
    standard?: StandardBody | undefined;
    dynamic?: boolean;
    result?: { expression: Node; source: SqlSource };
};
export type RoutineQuery = { command: SqlCommand; procedural?: PlpgsqlQuery | undefined; unread?: boolean };
export type SqlTarget = {
    kind: SqlKind | 'routine';
    name: string;
    arguments?: SqlArgument[] | undefined;
    exact?: boolean | undefined;
    qualified?: boolean | undefined;
};
export type SqlLookup = { target: SqlTarget; names: string[]; origin: SqlOrigin };
export type SqlMatch = {
    declaration?: SqlDeclaration;
    status: 'found' | 'missing' | 'wrong' | 'unclear';
    detail?: string | undefined;
};
export type SqlCaller = {
    name: string;
    id: string;
    job?: boolean;
    routine?: SqlDeclaration;
    trigger?: RowTrigger;
};
export type DeclarationSite = { step: number; declaration: SqlDeclaration; extension?: boolean };
export type SqlObservation = {
    caller: SqlCaller;
    step: number;
    origin: SqlOrigin;
    rule: string;
    target: string;
    message: string;
    lookup?: SqlLookup | undefined;
};
export type DependencyEdge = {
    from: number;
    to: number;
    origin: SqlOrigin;
    condition?: string | undefined;
    via?: SqlOrigin[] | undefined;
};
export type DependencyGraph = Map<number, DependencyEdge[]>;
export type GuardResult = { value: boolean; changed?: never } | { value?: never; changed: string[] };
export type WriteGuard = { condition?: string | undefined; changed?: string[] | undefined };
export type RoutineCall = WriteGuard & { from: number; lookup: SqlLookup; to?: number | undefined };
export type TableWrite = SqlWrite & WriteGuard & { origin: SqlOrigin; table: number };
export type RowTrigger = {
    id: number;
    name: string;
    relation: SqlDeclaration;
    reads: Map<string, SqlOrigin>;
    event: SqlEvent;
    routine: number;
    origin: SqlOrigin;
    fields: SqlNodeFields['CreateTrigStmt'];
    arguments: SqlCommand[];
    transitions: ReadonlyMap<string, string>;
};
export type ForeignAction = {
    name: string;
    child: number;
    parent: number;
    columns: string[];
    keys: string[];
    origin: SqlOrigin;
    onDelete: string | undefined;
    onUpdate: string | undefined;
    columnsOnDelete: string[];
};
export type DependencyState = {
    declarations: Map<string, SqlDeclaration[]>;
    dropped: Map<string, SqlOrigin>;
    calls: RoutineCall[];
    unbound: Map<string, RoutineCall[]>;
    writes: Map<number, TableWrite[]>;
    triggers: Map<number, RowTrigger>;
    actions: ForeignAction[];
    deferred: Map<string, boolean>;
    pending: Set<number>;
    runtimeRoutines: Set<number>;
    jobs: Map<string, { origin: SqlOrigin; step: number; name: string | undefined }>;
    role: DatabaseRole;
    search: string[] | null;
    defaults: Map<string, ReadonlyMap<string, boolean>>;
    roles: Map<string, ReadonlySet<string>>;
    noInherit: Set<string>;
    extensions: Map<string, { extension: string; kind: SqlKind }>;
    platform: boolean;
};
export type DependencyAnalysis = { nextId: number; state: DependencyState; findings: CheckFinding[]; blocked: boolean };
export type DependencyTrace = {
    state: DependencyState;
    session: MigrationSession;
    step: number;
    nextId: number;
    sites: Map<string, DeclarationSite[]>;
    observations: SqlObservation[];
    finalFile?: string | undefined;
    blocked: boolean;
    transaction?: DependencyTransaction | undefined;
    firstId: number;
    dirty: boolean;
    running: Set<number>;
    firing: Set<number>;
    script?: 'setup' | 'case';
    cycles: Map<string, SqlObservation>;
};
type TransactionSettings = { role: DatabaseRole; search: string[] | null };
type DependencyTransaction = TransactionSettings & {
    before: DependencyState;
    start: 'implicit' | 'explicit' | 'chain';
    points: Array<TransactionSettings & { state: DependencyState; name: string }>;
};
export type TransactionSteps = {
    apply: (step: DependencyStep) => Promise<void>;
    flush: () => void;
    inspect: (trace: DependencyTrace) => void;
    stop: (step: DependencyStep, message: string) => void;
};
export type QueryContext = WriteGuard & {
    trace: DependencyTrace;
    caller: SqlCaller;
    source: SqlSource;
    search: string[] | null;
    variables: Map<string, string>;
    values: Map<string | SqlNodeFields['FuncCall'], SqlValue>;
    predicates: Map<string, GuardResult>;
    transitions: Map<string, string[]>;
    bounds: Map<string, number>;
    rows: Map<string, string>;
    run: (context: QueryContext, step: DependencyStep) => Promise<void>;
    callee?: SqlCaller;
    mode: 'statement' | 'body' | 'trigger' | 'helper' | 'job';
};
export type DependencyStep = { statement: SqlStatement; source: SqlSource; origin: SqlOrigin };
export type ScriptReader = {
    session: CheckSession;
    scope: Scope;
    readable: ReadonlySet<string>;
    sources: Set<string>;
    unmatched: ReadonlySet<string>;
    syntax: TomlSyntax;
    findings: CheckFinding[];
};
export type ScriptRun = {
    name: string;
    keyPath: KeyPath;
    cases: string[];
    setup: string[];
    ready: boolean;
};
export type IncludeSite = { file: string; origin: SqlOrigin };
