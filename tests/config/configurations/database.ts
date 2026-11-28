// definer search path
export const DEFINER_FUNCTION_SQL =
    'CREATE FUNCTION grant_access() RETURNS void LANGUAGE sql SECURITY DEFINER AS $$ SELECT 1 $$;\n';
export const DEFINER_REPAIRS = [
    {
        name: 'replacement',
        sql: "CREATE OR REPLACE FUNCTION public.grant_access() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT 1 $$;\n",
    },
    { name: 'removal', sql: 'DROP FUNCTION public.grant_access();\n' },
] as const;
export const SECURITY_ALTERATIONS = [
    { change: 'SECURITY DEFINER', initial: '', unsafe: true },
    { change: 'SECURITY INVOKER', initial: 'SECURITY DEFINER', unsafe: false },
    { change: 'RESET search_path', initial: "SECURITY DEFINER SET search_path = ''", unsafe: true },
    { change: 'RESET ALL', initial: "SECURITY DEFINER SET search_path = ''", unsafe: true },
] as const;

// foreign key indexes
export const COMPOSITE_INDEX_CASES = [
    { columns: 'tenant_id, user_id', expected: [] },
    { columns: 'user_id, tenant_id, id', expected: [] },
    { columns: 'id, tenant_id, user_id', expected: ['foreign-key-index'] },
] as const;

// function size
export const FUNCTION_SIZE_LIMITS =
    '[limits.sql]\nmax_function_lines = 7\nmax_function_statements = 4\nmax_block_nesting = 1\nmax_function_parameters = 2\n';
export const FUNCTION_SIZE_FINDINGS = [
    { line: 1, rule: 'function-lines', message: 'app.settle has 8 code lines, over the limit of 7.' },
    { line: 1, rule: 'function-statements', message: 'app.settle has 5 statements, over the limit of 4.' },
    { line: 1, rule: 'block-nesting', message: 'app.settle has 2 levels of nesting, over the limit of 1.' },
    { line: 1, rule: 'function-parameters', message: 'app.settle has 3 parameters, over the limit of 2.' },
] as const;
export const FUNCTION_SIZE_SQL = `CREATE FUNCTION app.settle(p_one int, p_two int, p_three int) RETURNS int LANGUAGE plpgsql AS $$
DECLARE
    v_total int := 0;
BEGIN
    IF p_one > 0 THEN
        FOR i IN 1..p_two LOOP
            v_total := v_total + i;
        END LOOP;
    END IF;
    v_total := v_total + p_three;
    RETURN v_total;
END $$;
`;
export const SMALL_SETTLE_SQL =
    'CREATE OR REPLACE FUNCTION app.settle(p_one int, p_two int, p_three int) RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;\n';
export const TWO_STATEMENT_SQL =
    'CREATE FUNCTION app.pair() RETURNS int LANGUAGE sql AS $$\nSELECT 1;\nSELECT 2;\n$$;\n';

// migrations
export const FROZEN_MIGRATION_PATHS = ['db/V20240101__init.sql', 'db/V20240202__users.sql'] as const;
export const FROZEN_MIGRATION_CASES = [
    { through: '20240101', frozen: [FROZEN_MIGRATION_PATHS[0]] },
    { through: 'V20240101', frozen: [FROZEN_MIGRATION_PATHS[0]] },
    { through: 'none', frozen: [] },
    { through: 'all', frozen: FROZEN_MIGRATION_PATHS },
] as const;

// postgres generator
export const CHILD_MIGRATIONS = {
    'migrations/V1_root.sql': 'SELECT 1;\n',
    'app/migrations/V2_first.sql': 'SELECT 2;\n',
    'app/migrations/V10_next.sql': 'SELECT 10;\n',
    'other/migrations/V1_other.sql': 'SELECT 1;\n',
} as const;
export const CHILD_POSTGRES_SCOPE_TABLES = `[[scope]]
path = "app"

configurations = ["postgres"]
[scope.postgres]
frozen_through = "2"
`;
export const SQUAWK_MIGRATION_FILES = {
    'migrations/2_initial.sql': 'SELECT 1;\n',
    'migrations/10_next.sql': 'SELECT 1;\n',
    'migrations/9007199254740992_large.sql': 'SELECT 1;\n',
    'migrations/9007199254740993_later.sql': 'SELECT 1;\n',
    'migrations/V2_initial.sql': 'SELECT 1;\n',
} as const;

// schema
const ADDED_COLUMN_SQL =
    'CREATE TABLE posts (id int); ALTER TABLE posts ADD COLUMN user_id int REFERENCES users(id); CREATE INDEX post_users ON posts(user_id);';
const DROPPED_CONSTRAINTS_SQL = `
        CREATE TABLE posts (author_id int, team_id int,
            CONSTRAINT author_fk FOREIGN KEY(author_id) REFERENCES users(id),
            CONSTRAINT team_fk FOREIGN KEY(team_id) REFERENCES teams(id),
            CONSTRAINT author_unique UNIQUE(author_id));
        CREATE INDEX author_index ON posts(author_id);
        ALTER TABLE posts DROP CONSTRAINT author_fk, DROP CONSTRAINT author_unique;
    `;
const EQUIVALENT_INDEXES_SQL = `
        CREATE TABLE posts (author_id int REFERENCES users(id));
        ALTER TABLE posts ENABLE ROW LEVEL SECURITY;
        CREATE INDEX first ON posts(author_id);
        CREATE INDEX second ON posts(author_id);
        DROP INDEX first;
    `;
const UNNAMED_KEYS_SQL =
    'CREATE TABLE posts (id int PRIMARY KEY, author_id int REFERENCES users(id), title text UNIQUE, CHECK (id > 0));';
export const DATABASE_SCHEMA_CASES = [
    {
        name: 'table and column renames retain their foreign keys, indexes, and row security',
        migrations: [
            `CREATE TABLE teams (tenant_id int, user_id int, FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, user_id));
CREATE INDEX teams_lookup ON teams (tenant_id, user_id);
ALTER TABLE teams RENAME TO groups;
ALTER TABLE groups RENAME COLUMN tenant_id TO organization_id;
ALTER TABLE groups ENABLE ROW LEVEL SECURITY;
`,
        ],
        schema: {
            tables: ['public.groups'],
            secured: ['public.groups'],
            foreignKeys: ['public.groups (organization_id, user_id)'],
            indexed: [['public.groups', [['organization_id', 'user_id']]]],
        },
    },
    {
        name: 'keys count as indexes, a table constraint names its columns, and a dropped table leaves',
        migrations: [
            'CREATE TABLE posts (id UUID PRIMARY KEY, author_id UUID REFERENCES users (id), team_id UUID, CONSTRAINT team_fk FOREIGN KEY (team_id) REFERENCES teams (id));\nCREATE TABLE drafts (id UUID PRIMARY KEY, post_id UUID REFERENCES posts (id));',
            'CREATE INDEX posts_author_idx ON posts (author_id, id);\nDROP TABLE drafts;',
        ],
        schema: {
            tables: ['public.posts'],
            secured: [],
            foreignKeys: ['public.posts (author_id)', 'public.posts (team_id)'],
            indexed: [['public.posts', [['id'], ['author_id', 'id']]]],
        },
    },
    {
        name: 'table recreation discards security, keys, and indexes from the old table',
        migrations: [
            `
        CREATE TABLE posts (id int PRIMARY KEY, author_id int REFERENCES users(id));
        ALTER TABLE posts ENABLE ROW LEVEL SECURITY;
        CREATE INDEX authors ON posts(author_id);
        DROP TABLE posts;
        CREATE TABLE posts (id int, author_id int REFERENCES users(id));
    `,
        ],
        schema: { tables: ['public.posts'], secured: [], foreignKeys: ['public.posts (author_id)'], indexed: [] },
    },
    {
        name: 'removing one of two equivalent indexes preserves the other',
        migrations: [EQUIVALENT_INDEXES_SQL],
        schema: {
            tables: ['public.posts'],
            secured: ['public.posts'],
            foreignKeys: ['public.posts (author_id)'],
            indexed: [['public.posts', [['author_id']]]],
        },
    },
    {
        name: 'removing the second equivalent index removes the index, and disabling row security removes it',
        migrations: [EQUIVALENT_INDEXES_SQL, 'DROP INDEX second;\nALTER TABLE posts DISABLE ROW LEVEL SECURITY;\n'],
        schema: { tables: ['public.posts'], secured: [], foreignKeys: ['public.posts (author_id)'], indexed: [] },
    },
    {
        name: 'dropped foreign and unique constraints remove only the fields they own',
        migrations: [DROPPED_CONSTRAINTS_SQL],
        schema: {
            tables: ['public.posts'],
            secured: [],
            foreignKeys: ['public.posts (team_id)'],
            indexed: [['public.posts', [['author_id']]]],
        },
    },
    {
        name: 'an index dropped after its unique constraint leaves no index',
        migrations: [DROPPED_CONSTRAINTS_SQL, 'DROP INDEX author_index;'],
        schema: { tables: ['public.posts'], secured: [], foreignKeys: ['public.posts (team_id)'], indexed: [] },
    },
    {
        name: 'an unnamed foreign key does not count as an index',
        migrations: [UNNAMED_KEYS_SQL],
        schema: {
            tables: ['public.posts'],
            secured: [],
            foreignKeys: ['public.posts (author_id)'],
            indexed: [['public.posts', [['id'], ['title']]]],
        },
    },
    {
        name: 'an unnamed foreign key is dropped by the PostgreSQL default name',
        migrations: [UNNAMED_KEYS_SQL, 'ALTER TABLE posts DROP CONSTRAINT posts_author_id_fkey;'],
        schema: {
            tables: ['public.posts'],
            secured: [],
            foreignKeys: [],
            indexed: [['public.posts', [['id'], ['title']]]],
        },
    },
    {
        name: 'a column addition adds its foreign key and index',
        migrations: [ADDED_COLUMN_SQL],
        schema: {
            tables: ['public.posts'],
            secured: [],
            foreignKeys: ['public.posts (user_id)'],
            indexed: [['public.posts', [['user_id']]]],
        },
    },
    {
        name: 'a column removal removes its foreign key and index',
        migrations: [ADDED_COLUMN_SQL, 'ALTER TABLE posts DROP COLUMN user_id;'],
        schema: { tables: ['public.posts'], secured: [], foreignKeys: [], indexed: [] },
    },
    {
        name: 'renamed constraints and indexes can be dropped by their new names',
        migrations: [
            'CREATE TABLE posts (id int, user_id int, CONSTRAINT user_fk FOREIGN KEY(user_id) REFERENCES users(id)); CREATE INDEX user_idx ON posts(user_id); ALTER TABLE posts RENAME CONSTRAINT user_fk TO renamed_fk; ALTER INDEX user_idx RENAME TO renamed_idx; ALTER TABLE posts DROP CONSTRAINT renamed_fk; DROP INDEX renamed_idx;',
        ],
        schema: { tables: ['public.posts'], secured: [], foreignKeys: [], indexed: [] },
    },
    {
        name: 'partial indexes do not cover foreign keys, and schema changes retain security and index ownership',
        migrations: [
            'CREATE TABLE posts (id int, user_id int REFERENCES users(id)); CREATE INDEX partial_users ON posts(user_id) WHERE user_id > 0; ALTER TABLE posts ENABLE ROW LEVEL SECURITY; ALTER TABLE posts SET SCHEMA client;',
        ],
        schema: {
            tables: ['client.posts'],
            secured: ['client.posts'],
            foreignKeys: ['client.posts (user_id)'],
            indexed: [],
        },
    },
] as const;
export const FUNCTION_STATE_CASES = [
    {
        name: 'volatility comes from CREATE and a later ALTER, and a function that returns trigger is a trigger function',
        migrations: [
            'CREATE FUNCTION app.count_rows() RETURNS integer LANGUAGE sql STABLE AS $$ SELECT 1 $$;\nCREATE FUNCTION app.touch() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;\n',
            'ALTER FUNCTION app.touch() VOLATILE;\n',
        ],
        functions: [
            { name: 'app.count_rows', volatility: 'stable', trigger: false, callableByPublic: true, grants: [] },
            { name: 'app.touch', volatility: 'volatile', trigger: true, callableByPublic: true, grants: [] },
        ],
    },
    {
        name: 'a revoke from PUBLIC covers one function, or every function of a schema',
        migrations: [
            'CREATE FUNCTION app.one() RETURNS integer LANGUAGE sql AS $$ SELECT 1 $$;\nCREATE FUNCTION app.two() RETURNS integer LANGUAGE sql AS $$ SELECT 2 $$;\nCREATE FUNCTION api.three() RETURNS integer LANGUAGE sql AS $$ SELECT 3 $$;\nREVOKE EXECUTE ON FUNCTION app.one() FROM PUBLIC;\nREVOKE ALL ON ALL FUNCTIONS IN SCHEMA api FROM PUBLIC;\n',
        ],
        functions: [
            { name: 'app.one', volatility: undefined, trigger: false, callableByPublic: false, grants: [] },
            { name: 'app.two', volatility: undefined, trigger: false, callableByPublic: true, grants: [] },
            { name: 'api.three', volatility: undefined, trigger: false, callableByPublic: false, grants: [] },
        ],
    },
    {
        name: 'only global default privileges take EXECUTE from PUBLIC, and a schema default adds it back',
        migrations: [
            'ALTER DEFAULT PRIVILEGES IN SCHEMA app REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;\nCREATE FUNCTION app.early() RETURNS integer LANGUAGE sql AS $$ SELECT 1 $$;\n',
            'ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;\nCREATE FUNCTION app.late() RETURNS integer LANGUAGE sql AS $$ SELECT 2 $$;\nALTER DEFAULT PRIVILEGES IN SCHEMA api GRANT EXECUTE ON FUNCTIONS TO PUBLIC;\nCREATE FUNCTION api.open() RETURNS integer LANGUAGE sql AS $$ SELECT 3 $$;\n',
        ],
        functions: [
            { name: 'app.early', volatility: undefined, trigger: false, callableByPublic: true, grants: [] },
            { name: 'app.late', volatility: undefined, trigger: false, callableByPublic: false, grants: [] },
            { name: 'api.open', volatility: undefined, trigger: false, callableByPublic: true, grants: [] },
        ],
    },
    {
        name: 'named roles gain and lose EXECUTE, and CREATE OR REPLACE keeps the privileges',
        migrations: [
            'CREATE FUNCTION app.one() RETURNS integer LANGUAGE sql AS $$ SELECT 1 $$;\nREVOKE ALL ON FUNCTION app.one() FROM PUBLIC;\nGRANT EXECUTE ON FUNCTION app.one() TO reader, writer;\nREVOKE EXECUTE ON FUNCTION app.one FROM writer;\n',
            'CREATE OR REPLACE FUNCTION app.one() RETURNS integer LANGUAGE sql IMMUTABLE AS $$ SELECT 2 $$;\n',
        ],
        functions: [
            { name: 'app.one', volatility: 'immutable', trigger: false, callableByPublic: false, grants: ['reader'] },
        ],
    },
] as const;

// trivial functions
export const DOUBLE_FUNCTION_SQL =
    'CREATE FUNCTION app.double(p int) RETURNS int LANGUAGE sql AS $$ SELECT p * 2 $$;\n';
export const FIVE_LINE_FUNCTION_SQL = `CREATE FUNCTION app.clamp(p int) RETURNS int LANGUAGE plpgsql AS $$
BEGIN
    IF p < 0 THEN
        RETURN 0;
    END IF;
    p := p + 1;
    RETURN p;
END $$;
`;
export const TOTAL_FUNCTION_SQL =
    'CREATE FUNCTION app.total(p int) RETURNS int LANGUAGE sql AS $$ SELECT app.double(p) + 1 $$;\nGRANT EXECUTE ON FUNCTION app.total(int) TO reader;\n';
export const TRIGGER_FUNCTION_SQL =
    'CREATE FUNCTION app.touch() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;\n';
export const TWICE_FUNCTION_SQL =
    'CREATE FUNCTION app.twice(p int) RETURNS int LANGUAGE sql AS $$ SELECT app.double(p) * 2 $$;\nGRANT EXECUTE ON FUNCTION app.twice(int) TO reader;\n';
