import type { ObjectType } from '@pgsql/types';
import type { RuleExplanations } from '#cli/types/tools.ts';

export const BANNER_LINE_MESSAGE = 'Write each banner line as `--`, a space, and 76 `=`.';
export const BANNER_TITLE_MESSAGE = 'Give a section banner one title line.';
export const CHECK_FUNCTIONS_SECTION = 'Check functions';
export const COMMENT_PREFIX = /^--[ \t]?/u;
export const CRON_SCHEMA = 'cron';
export const DATA_API_CHANNEL = 'pgrst';
// The first title of a banner of the file header, in any case.
export const FILE_HEADER_TITLE = /^(?:Migration|Purpose):/iu;
export const MIGRATION_SECTIONS = [
    'Extensions',
    'Schema',
    'Roles',
    'Types',
    'Check functions',
    'Tables',
    'Internal functions',
    'Trigger functions',
    'RPC functions',
    'Views',
    'Indexes',
    'Triggers',
    'Row Level Security',
    'Comments',
    'Grants',
    'Rows',
    'Buckets',
    'Cron',
    'Realtime',
    'Data API',
] as const;
export const FUNCTION_SECTIONS = [
    'Check functions',
    'Internal functions',
    'RPC functions',
] as const satisfies ReadonlyArray<(typeof MIGRATION_SECTIONS)[number]>;
// The sections that hold a statement on an object of each kind: a drop, a rename, or a move to another schema.
export const KIND_SECTIONS: Readonly<Partial<Record<ObjectType, ReadonlyArray<(typeof MIGRATION_SECTIONS)[number]>>>> =
    {
        OBJECT_EXTENSION: ['Extensions'],
        OBJECT_SCHEMA: ['Schema'],
        OBJECT_ROLE: ['Roles'],
        OBJECT_TYPE: ['Types'],
        OBJECT_DOMAIN: ['Types'],
        OBJECT_TABLE: ['Tables'],
        OBJECT_COLUMN: ['Tables'],
        OBJECT_TABCONSTRAINT: ['Tables'],
        OBJECT_SEQUENCE: ['Tables'],
        OBJECT_FUNCTION: [...FUNCTION_SECTIONS, 'Trigger functions'],
        OBJECT_PROCEDURE: FUNCTION_SECTIONS,
        OBJECT_ROUTINE: [...FUNCTION_SECTIONS, 'Trigger functions'],
        OBJECT_VIEW: ['Views'],
        OBJECT_MATVIEW: ['Views'],
        OBJECT_INDEX: ['Indexes'],
        OBJECT_TRIGGER: ['Triggers'],
        OBJECT_EVENT_TRIGGER: ['Triggers'],
        OBJECT_POLICY: ['Row Level Security'],
        OBJECT_PUBLICATION: ['Realtime'],
    };
export const NO_SECTIONS_MESSAGE = 'Put the statements of this migration under section banners.';
// The sections of the statements that their fields place, such as an INSERT into storage.buckets.
export const PLACED_SECTIONS = {
    buckets: ['Buckets'],
    cron: ['Cron'],
    dataApi: ['Data API'],
    roles: ['Roles'],
    rowSecurity: ['Row Level Security'],
    rows: ['Rows'],
    tables: ['Tables'],
    triggerFunctions: ['Trigger functions'],
    views: ['Views'],
} as const satisfies Readonly<Record<string, ReadonlyArray<(typeof MIGRATION_SECTIONS)[number]>>>;
// Comment lines with only a line break and indentation between them form one block.
export const POSTGRES_LINE_BREAK_GAP = /^[ \t\r]*\n[ \t]*$/u;
export const PREAMBLE_MESSAGE =
    'Put this statement under the banner of its section. Only SET statements come before the first banner.';
export const PREAMBLE_STATEMENTS: ReadonlySet<string> = new Set(['VariableSetStmt']);
export const ROW_SECURITY_FIRST_MESSAGE = 'Enable row level security on every table before the first policy.';
export const ROW_SECURITY_RUN_MESSAGE = 'Sort this run of ROW LEVEL SECURITY statements by length, shortest first.';
export const ROW_SECURITY_SECTION = 'Row Level Security';
export const ROW_SECURITY_SUBTYPES: ReadonlySet<string> = new Set([
    'AT_EnableRowSecurity',
    'AT_DisableRowSecurity',
    'AT_ForceRowSecurity',
    'AT_NoForceRowSecurity',
]);
const SECTION_BANNER_EQUALS = 76;
export const SECTION_BANNER_LINE = `-- ${'='.repeat(SECTION_BANNER_EQUALS)}`;
// A comment line of only `=` signs, of any width, opens or closes a banner.
export const SECTION_BANNER_PATTERN = /^--[ \t]*=+[ \t]*$/u;
const SECTION_ORDER =
    'Extensions, Schema, Roles, Types, Check functions, Tables, Internal functions, Trigger functions, RPC functions, Views, Indexes, Triggers, Row Level Security, Comments, Grants, Rows, Buckets, Cron, Realtime, Data API';
export const SECTION_RULES = {
    banner: 'section-banner',
    order: 'section-order',
    empty: 'empty-section',
    misplaced: 'misplaced-statement',
    checkFunction: 'check-function',
    alteration: 'table-alteration',
    rowSecurity: 'row-security-order',
    rowSecurityLength: 'row-security-length',
} as const;
export const SECTION_EXPLANATIONS = {
    [SECTION_RULES.banner]: {
        description:
            'Each section of a migration opens with a banner: a line of `--` and 76 `=`, one title line, and the same line again. The title names a section in the case of the list below, with `: <topic>` after it for a topic. The titles of the file header, `Migration:` and `Purpose:`, may take any case.',
        why: 'The same banners in every migration let a reader find the tables, the functions, or the grants of any file at once.',
        fix: `Write the banner lines as \`--\`, a space, and 76 \`=\`, and title the banner with one of: ${SECTION_ORDER}.`,
        example: '`-- API functions` between two banner lines reports `section-banner`. Title it `-- RPC functions`.',
    },
    [SECTION_RULES.order]: {
        description: `The sections of a migration keep the order ${SECTION_ORDER}, and the topics of a section sit next to each other.`,
        why: 'Each section reads only what the sections above it create: indexes and policies call functions, triggers run trigger functions, and the triggers validate the rows inserted below them.',
        fix: 'Move the section, with its banner and statements, to its place in the order.',
        example: 'An Indexes section above Internal functions reports `section-order`.',
    },
    [SECTION_RULES.empty]: {
        description: 'Each section banner has at least one statement under it.',
        why: 'An empty section tells the reader to look for statements that are not there.',
        fix: 'Delete the banner, or move the statements of that section under it.',
        example: 'A Views banner followed straight by the Indexes banner reports `empty-section`.',
    },
    [SECTION_RULES.misplaced]: {
        description:
            'Each statement sits in the section of its kind, and only `SET` statements come before the first banner.',
        why: 'A statement outside its section hides from the reader who looks for it there.',
        fix: 'Move the statement under the banner of the section that the finding names.',
        example: '`CREATE INDEX` under the Tables banner reports `misplaced-statement`. Move it to Indexes.',
    },
    [SECTION_RULES.checkFunction]: {
        description:
            'A function sits above Tables, under Check functions, only when a table of the migration calls it in a check, a default, or a generated column, or when such a check function calls it.',
        why: 'Postgres needs such a function before the table, and the section tells the reader why the function comes first.',
        fix: 'Move the function to Internal functions, or call it from the table that needs it.',
        example:
            'A function under Check functions that no `CREATE TABLE` of the migration calls reports `check-function`.',
    },
    [SECTION_RULES.alteration]: {
        description: 'A migration never alters a table that it creates, except to turn on row level security.',
        why: 'One `CREATE TABLE` that holds every column and constraint shows the whole table in one place.',
        fix: 'Move the column, constraint, or default into the `CREATE TABLE` statement.',
        example:
            '`ALTER TABLE app.items ADD CONSTRAINT ...` after `CREATE TABLE app.items` reports `table-alteration`.',
    },
    [SECTION_RULES.rowSecurity]: {
        description:
            'Row Level Security turns on row level security for every table first, then holds the policies. The policies of each role keep the order in which the migration creates the tables.',
        why: 'A reader then sees at once which tables are protected, and finds the policies of a table where its creation order puts them.',
        fix: 'Move the `ENABLE ROW LEVEL SECURITY` lines above the first policy, and order the policies of each role by table.',
        example: '`ENABLE ROW LEVEL SECURITY` after a `CREATE POLICY` reports `row-security-order`.',
    },
    [SECTION_RULES.rowSecurityLength]: {
        description:
            'Each run of the `ALTER TABLE` lines of row level security, the lines that no blank line or comment splits, is sorted by length, shortest first. `ENABLE`, `DISABLE`, `FORCE`, and `NO FORCE` lines each form their own runs.',
        why: 'A run sorted by length reads as one block, and a missing or repeated table stands out.',
        fix: 'Run `gspot check --fix`, which sorts the run by length, shortest first.',
        example:
            '`ALTER TABLE app.orders ENABLE ROW LEVEL SECURITY;` above `ALTER TABLE app.items ENABLE ROW LEVEL SECURITY;` reports `row-security-length` on the second line.',
    },
} as const satisfies RuleExplanations;
export const SECTION_TOPIC_SEPARATOR = ': ';
// The sections that hold each kind of statement whose section its kind alone decides.
export const STATEMENT_SECTIONS = {
    CreateExtensionStmt: ['Extensions'],
    AlterExtensionStmt: ['Extensions'],
    CreateSchemaStmt: ['Schema'],
    CreateRoleStmt: ['Roles'],
    AlterRoleStmt: ['Roles'],
    DropRoleStmt: ['Roles'],
    GrantRoleStmt: ['Roles'],
    CompositeTypeStmt: ['Types'],
    CreateEnumStmt: ['Types'],
    AlterEnumStmt: ['Types'],
    CreateDomainStmt: ['Types'],
    AlterDomainStmt: ['Types'],
    CreateRangeStmt: ['Types'],
    CreateStmt: ['Tables'],
    CreateSeqStmt: ['Tables'],
    AlterSeqStmt: ['Tables'],
    AlterFunctionStmt: [...FUNCTION_SECTIONS, 'Trigger functions'],
    ViewStmt: ['Views'],
    IndexStmt: ['Indexes'],
    CreateTrigStmt: ['Triggers'],
    CreateEventTrigStmt: ['Triggers'],
    CreatePolicyStmt: ['Row Level Security'],
    AlterPolicyStmt: ['Row Level Security'],
    CommentStmt: ['Comments'],
    GrantStmt: ['Grants'],
    AlterDefaultPrivilegesStmt: ['Grants'],
    AlterOwnerStmt: ['Grants'],
    CreatePublicationStmt: ['Realtime'],
    AlterPublicationStmt: ['Realtime'],
} as const satisfies Readonly<Record<string, ReadonlyArray<(typeof MIGRATION_SECTIONS)[number]>>>;
export const TABLE_ORDER_MESSAGE = 'Keep the tables of this section in the order that the migration creates them.';
