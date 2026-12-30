// default names
const LONG_NAMES_SQL =
    'CREATE TABLE subscription_renewal_reminders_for_customers (notification_preference_identifier int REFERENCES users (id));\nCREATE TABLE "étéétéétéétéétéétéétéétéétéétéétéété" ("çolumnçolumnçolumnçolumnçolumn" int REFERENCES users (id));\n';
const UNNAMED_KEYS_SQL =
    'CREATE TABLE posts (id int PRIMARY KEY, author_id int REFERENCES users (id), title text UNIQUE, CHECK (id > 0));\n';
export const DEFAULT_NAME_CASES = [
    {
        name: 'an unnamed foreign key is dropped by the name that PostgreSQL gives it',
        files: {
            'migrations/1_posts.sql': UNNAMED_KEYS_SQL,
            'migrations/2_change.sql': 'ALTER TABLE posts DROP CONSTRAINT posts_author_id_fkey;\n',
        },
        fingerprints: [],
    },
    {
        name: 'the replay keeps the unnamed foreign keys of long table and column names',
        files: { 'migrations/1_tables.sql': LONG_NAMES_SQL },
        fingerprints: [
            'public.subscription_renewal_reminders_for_customers(notification_preference_identifier)',
            'public.étéétéétéétéétéétéétéétéétéétéétéété(çolumnçolumnçolumnçolumnçolumn)',
        ],
    },
    {
        name: 'a long default name is cut at 63 bytes, and never inside a character',
        files: {
            'migrations/1_tables.sql': LONG_NAMES_SQL,
            'migrations/2_change.sql':
                'ALTER TABLE subscription_renewal_reminders_for_customers DROP CONSTRAINT subscription_renewal_reminder_notification_preference_iden_fkey;\nALTER TABLE "étéétéétéétéétéétéétéétéétéétéétéété" DROP CONSTRAINT "étéétéétéétéétéét_çolumnçolumnçolumnçolumn_fkey";\n',
        },
        fingerprints: [],
    },
    {
        name: 'DROP INDEX finds an unnamed index by the name that PostgreSQL gives it',
        files: {
            'migrations/1_members.sql': `CREATE TABLE members (team_id int REFERENCES teams (id));
CREATE INDEX ON members (team_id);
DROP INDEX members_team_id_idx;
`,
        },
        fingerprints: ['public.members(team_id)'],
    },
    {
        name: 'DROP INDEX finds an unnamed index on expressions by the name that PostgreSQL gives it',
        files: {
            'migrations/1_members.sql': `CREATE TABLE members (team_id int REFERENCES teams (id), name text);
CREATE INDEX ON members (team_id, lower(name), (team_id + 1));
DROP INDEX members_team_id_lower_expr_idx;
`,
        },
        fingerprints: ['public.members(team_id)'],
    },
    {
        name: 'DROP INDEX finds an unnamed index on a cast, a keyword, or a call by the name that PostgreSQL gives it',
        files: {
            'migrations/1_accounts.sql': `CREATE TABLE events (account_id int REFERENCES accounts (id), created_at timestamptz);
CREATE INDEX ON events (account_id, (created_at::date));
DROP INDEX events_account_id_created_at_idx;
CREATE TABLE notes (account_id int REFERENCES accounts (id), kind text);
CREATE INDEX ON notes (account_id, coalesce(kind, ''));
DROP INDEX notes_account_id_coalesce_idx;
CREATE TABLE tags (account_id int REFERENCES accounts (id), name text);
CREATE INDEX ON tags (account_id, lower(name));
DROP INDEX tags_account_id_lower_idx;
`,
        },
        fingerprints: ['public.events(account_id)', 'public.notes(account_id)', 'public.tags(account_id)'],
    },
    {
        name: 'DROP INDEX finds an unnamed index on a wrapped expression by the name that PostgreSQL gives it',
        files: {
            'migrations/1_items.sql': `CREATE TABLE items (account_id int REFERENCES accounts (id), data jsonb, name text, done boolean);
CREATE INDEX ON items (account_id, ((data->>'k')::int));
DROP INDEX items_account_id_int4_idx;
CREATE INDEX ON items (account_id, ((data->>'k')::text::int));
DROP INDEX items_account_id_int4_idx;
CREATE INDEX ON items (account_id, ((name)));
DROP INDEX items_account_id_name_idx;
CREATE INDEX ON items (account_id, (name COLLATE "C"));
DROP INDEX items_account_id_name_idx;
CREATE INDEX ON items (account_id, (CASE WHEN done THEN name END));
DROP INDEX items_account_id_case_idx;
CREATE INDEX ON items (account_id, (CASE WHEN done THEN 1 ELSE length(name) END));
DROP INDEX items_account_id_length_idx;
CREATE INDEX ON items (account_id, nullif(name, ''), greatest(account_id, 0));
DROP INDEX items_account_id_nullif_greatest_idx;
`,
        },
        fingerprints: ['public.items(account_id)'],
    },
    {
        name: 'DROP INDEX finds an unnamed index with INCLUDE columns by the name that PostgreSQL gives it',
        files: {
            'migrations/1_members.sql': `CREATE TABLE members (team_id int REFERENCES teams (id), role text);
CREATE INDEX ON members (team_id) INCLUDE (role);
DROP INDEX members_team_id_role_idx;
`,
        },
        fingerprints: ['public.members(team_id)'],
    },
    {
        name: 'DROP CONSTRAINT finds an unnamed key with INCLUDE columns by the name that PostgreSQL gives it',
        files: {
            'migrations/1_members.sql':
                'CREATE TABLE members (team_id int REFERENCES teams (id), role text, UNIQUE (team_id) INCLUDE (role));\nALTER TABLE members DROP CONSTRAINT members_team_id_role_key;\n',
        },
        fingerprints: ['public.members(team_id)'],
    },
    {
        name: 'USING INDEX adopts an unnamed index by the name that PostgreSQL gives it',
        files: {
            'migrations/1_members.sql': `CREATE TABLE members (team_id int REFERENCES teams (id));
CREATE UNIQUE INDEX ON members (team_id);
ALTER TABLE members ADD CONSTRAINT members_team_key UNIQUE USING INDEX members_team_id_idx;
ALTER TABLE members DROP CONSTRAINT members_team_key;
`,
        },
        fingerprints: ['public.members(team_id)'],
    },
] as const;

// schema replay
const ADDED_COLUMN_SQL =
    'CREATE TABLE posts (id int);\nALTER TABLE posts ADD COLUMN user_id int REFERENCES users (id);\n';
const DROPPED_CONSTRAINTS_SQL = `CREATE TABLE posts (
    author_id int,
    team_id int,
    CONSTRAINT author_fk FOREIGN KEY (author_id) REFERENCES users (id),
    CONSTRAINT team_fk FOREIGN KEY (team_id) REFERENCES teams (id),
    CONSTRAINT author_unique UNIQUE (author_id)
);
CREATE INDEX author_index ON posts (author_id);
ALTER TABLE posts DROP CONSTRAINT team_fk, DROP CONSTRAINT author_unique;
`;
const EQUIVALENT_INDEXES_SQL = `CREATE TABLE posts (author_id int REFERENCES users (id));
CREATE INDEX first ON posts (author_id);
CREATE INDEX second ON posts (author_id);
DROP INDEX first;
`;
const RENAMED_UNIQUE_SQL = `CREATE TABLE posts (tenant_id int, user_id int, FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, user_id));
CREATE UNIQUE INDEX author_index ON posts (user_id);
ALTER INDEX author_index RENAME TO authors;
ALTER TABLE posts ADD CONSTRAINT author_key UNIQUE USING INDEX authors;
`;
export const DATABASE_SCHEMA_CASES = [
    {
        name: 'table and column renames move the foreign keys and indexes of the table',
        files: {
            'migrations/1_teams.sql': `CREATE TABLE teams (tenant_id int, user_id int, owner_id int, FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, user_id), FOREIGN KEY (owner_id) REFERENCES users (id));
CREATE INDEX teams_lookup ON teams (tenant_id, user_id);
ALTER TABLE teams RENAME TO groups;
ALTER TABLE groups RENAME COLUMN tenant_id TO organization_id;
`,
        },
        fingerprints: ['public.groups(owner_id)'],
    },
    {
        name: 'a primary key counts as an index, a table constraint names its columns, and a dropped table takes its foreign keys',
        files: {
            'migrations/1_posts.sql':
                'CREATE TABLE posts (id uuid PRIMARY KEY REFERENCES users (id), author_id uuid REFERENCES users (id), team_id uuid, CONSTRAINT team_fk FOREIGN KEY (team_id) REFERENCES teams (id));\nCREATE TABLE drafts (id uuid PRIMARY KEY, post_id uuid REFERENCES posts (id));\n',
            'migrations/2_change.sql':
                'CREATE INDEX posts_author_index ON posts (author_id, id);\nDROP TABLE drafts;\n',
        },
        fingerprints: ['public.posts(team_id)'],
    },
    {
        name: 'a table created again keeps no foreign key or index of the dropped table',
        files: {
            'migrations/1_posts.sql': `CREATE TABLE posts (id int PRIMARY KEY, author_id int REFERENCES users (id));
CREATE INDEX authors ON posts (author_id);
DROP TABLE posts;
CREATE TABLE posts (id int, author_id int REFERENCES users (id));
`,
        },
        fingerprints: ['public.posts(author_id)'],
    },
    {
        name: 'dropping one of two equivalent indexes keeps the other',
        files: { 'migrations/1_posts.sql': EQUIVALENT_INDEXES_SQL },
        fingerprints: [],
    },
    {
        name: 'dropping the second of two equivalent indexes leaves the foreign key without an index',
        files: { 'migrations/1_posts.sql': EQUIVALENT_INDEXES_SQL, 'migrations/2_change.sql': 'DROP INDEX second;\n' },
        fingerprints: ['public.posts(author_id)'],
    },
    {
        name: 'dropped foreign and unique constraints remove only what they own',
        files: { 'migrations/1_posts.sql': DROPPED_CONSTRAINTS_SQL },
        fingerprints: [],
    },
    {
        name: 'an index dropped after a unique constraint on its columns leaves the foreign key without an index',
        files: {
            'migrations/1_posts.sql': DROPPED_CONSTRAINTS_SQL,
            'migrations/2_change.sql': 'DROP INDEX author_index;\n',
        },
        fingerprints: ['public.posts(author_id)'],
    },
    {
        name: 'an unnamed foreign key does not count as an index',
        files: { 'migrations/1_posts.sql': UNNAMED_KEYS_SQL },
        fingerprints: ['public.posts(author_id)'],
    },
    {
        name: 'a CHECK on a foreign key column does not count as an index',
        files: { 'migrations/1_posts.sql': 'CREATE TABLE posts (user_id int REFERENCES users CHECK (user_id > 0));\n' },
        fingerprints: ['public.posts(user_id)'],
    },
    {
        name: 'a column addition adds its foreign key',
        files: { 'migrations/1_posts.sql': ADDED_COLUMN_SQL },
        fingerprints: ['public.posts(user_id)'],
    },
    {
        name: 'a column removal removes its foreign key',
        files: {
            'migrations/1_posts.sql': ADDED_COLUMN_SQL,
            'migrations/2_change.sql': 'ALTER TABLE posts DROP COLUMN user_id;\n',
        },
        fingerprints: [],
    },
    {
        name: 'a column removal removes its index',
        files: {
            'migrations/1_posts.sql': ADDED_COLUMN_SQL,
            'migrations/2_change.sql': `CREATE INDEX post_users ON posts (user_id);
ALTER TABLE posts DROP COLUMN user_id;
ALTER TABLE posts ADD COLUMN user_id int REFERENCES users (id);
`,
        },
        fingerprints: ['public.posts(user_id)'],
    },
    {
        name: 'a renamed constraint and a renamed index are dropped by their new names',
        files: {
            'migrations/1_posts.sql': `CREATE TABLE posts (user_id int, team_id int, CONSTRAINT user_fk FOREIGN KEY (user_id) REFERENCES users (id), FOREIGN KEY (team_id) REFERENCES teams (id));
CREATE INDEX team_index ON posts (team_id);
ALTER TABLE posts RENAME CONSTRAINT user_fk TO renamed_fk;
ALTER INDEX team_index RENAME TO renamed_index;
ALTER TABLE posts DROP CONSTRAINT renamed_fk;
DROP INDEX renamed_index;
`,
        },
        fingerprints: ['public.posts(team_id)'],
    },
    {
        name: 'SET SCHEMA moves a table with its foreign keys and indexes',
        files: {
            'migrations/1_posts.sql': `CREATE TABLE posts (user_id int REFERENCES users (id), team_id int REFERENCES teams (id));
CREATE INDEX posts_team ON posts (team_id);
ALTER TABLE posts SET SCHEMA client;
`,
        },
        fingerprints: ['client.posts(user_id)'],
    },
    {
        name: 'a renamed unique index keeps its flag, and a key takes it over by its new name with USING INDEX',
        files: { 'migrations/1_posts.sql': RENAMED_UNIQUE_SQL },
        fingerprints: [],
    },
    {
        name: 'dropping a key that took over an index with USING INDEX drops the index',
        files: {
            'migrations/1_posts.sql': RENAMED_UNIQUE_SQL,
            'migrations/2_change.sql': 'ALTER TABLE posts DROP CONSTRAINT author_key;\n',
        },
        fingerprints: ['public.posts(tenant_id, user_id)'],
    },
    {
        name: 'dropping a table drops the foreign keys that reference it',
        files: {
            'migrations/1_users.sql': `CREATE TABLE users (id int PRIMARY KEY);
CREATE TABLE posts (author_id int REFERENCES users (id));
DROP TABLE users;
`,
        },
        fingerprints: [],
    },
    {
        name: 'a foreign key follows the renamed table that it references, so dropping that table drops it',
        files: {
            'migrations/1_teams.sql': `CREATE TABLE teams (id int PRIMARY KEY);
CREATE TABLE members (team_id int REFERENCES teams);
ALTER TABLE teams RENAME TO squads;
ALTER TABLE squads SET SCHEMA app;
DROP TABLE app.squads;
`,
        },
        fingerprints: [],
    },
    {
        name: 'dropping a schema drops the foreign keys that reference its tables',
        files: {
            'migrations/1_parents.sql': `CREATE TABLE app.parents (id int PRIMARY KEY);
CREATE TABLE children (parent_id int REFERENCES app.parents (id));
DROP SCHEMA app CASCADE;
`,
        },
        fingerprints: [],
    },
] as const;
