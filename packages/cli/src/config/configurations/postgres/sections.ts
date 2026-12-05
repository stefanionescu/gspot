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
export const KIND_SECTIONS = {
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
} as const satisfies Readonly<Record<string, ReadonlyArray<(typeof MIGRATION_SECTIONS)[number]>>>;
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
