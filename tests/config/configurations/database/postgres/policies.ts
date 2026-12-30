import { CHANGE_MIGRATION_PATH } from '#tests/config/configurations/database/postgres/migrations.ts';

// policy clauses
export const OPEN_CLAUSE_CASES = [
    { clause: 'FOR SELECT TO reader USING (true)', positions: [[1, 43]] },
    { clause: 'FOR INSERT TO writer WITH CHECK (true)', positions: [[1, 43]] },
    { clause: 'FOR UPDATE TO writer USING (false)\n    WITH CHECK (true)', positions: [[2, 5]] },
    {
        clause: 'FOR UPDATE TO writer USING (true)\n    WITH CHECK (true)',
        positions: [
            [1, 43],
            [2, 5],
        ],
    },
    {
        clause: 'FOR UPDATE TO writer USING (true) -- Readers can see every row.\n    WITH CHECK (true)',
        positions: [[2, 5]],
    },
    {
        clause: `FOR UPDATE TO writer USING (true)
    -- Staff can edit every row.
    WITH CHECK (true)`,
        positions: [[1, 43]],
    },
    { clause: 'FOR ALL TO writer USING (true)', positions: [[1, 40]] },
    { clause: 'FOR ALL TO reader USING (true) WITH CHECK (false)', positions: [[1, 40]] },
] as const;
export const POLICY_EDIT = `CREATE POLICY edits ON plans FOR UPDATE TO writer
    USING (true)
    WITH CHECK (false);
ALTER POLICY edits ON plans
    WITH CHECK (true);
`;
export const POLICY_SCOPES = `CREATE TABLE public.plans(id INT);
CREATE TABLE private.plans(id INT);
CREATE POLICY read ON public.plans USING (true);
CREATE POLICY read ON private.plans USING (true);
`;

// policy names
const SHOPPER_POLICY_SQL = 'CREATE POLICY shopper_can_read_orders ON app.orders FOR SELECT TO shopper USING (true);\n';
export const POLICY_NAME_CASES = [
    {
        name: 'a role, its action, and the table it guards',
        sql: SHOPPER_POLICY_SQL,
        reported: false,
    },
    {
        name: 'user for the authenticated role on a FOR ALL policy',
        sql: 'CREATE POLICY user_can_manage_cards ON app.cards FOR ALL TO authenticated USING (true);\n',
        reported: false,
    },
    {
        name: 'the authenticated role written as itself',
        sql: 'CREATE POLICY authenticated_can_update_profiles ON app.profiles FOR UPDATE TO authenticated USING (true);\n',
        reported: false,
    },
    {
        name: 'the current user written as its keyword',
        sql: 'CREATE POLICY current_user_can_read_orders ON app.orders FOR SELECT TO current_user USING (true);\n',
        reported: false,
    },
    {
        name: 'two roles joined in the order of TO',
        sql: 'CREATE POLICY shopper_and_reader_can_read_orders ON app.orders FOR SELECT TO shopper, reader USING (true);\n',
        reported: false,
    },
    {
        name: 'a name without the template',
        sql: 'CREATE POLICY reads_orders ON app.orders FOR SELECT TO shopper USING (true);\n',
        reported: true,
    },
    {
        name: 'an action that the command does not take',
        sql: 'CREATE POLICY shopper_can_write_orders ON app.orders FOR SELECT TO shopper USING (true);\n',
        reported: true,
    },
    {
        name: 'a role that the policy does not name',
        sql: 'CREATE POLICY reader_can_read_orders ON app.orders FOR SELECT TO shopper USING (true);\n',
        reported: true,
    },
    {
        name: 'one of two roles',
        sql: 'CREATE POLICY shopper_can_read_orders ON app.orders FOR SELECT TO shopper, reader USING (true);\n',
        reported: true,
    },
] as const;

// renames
export const POLICY_RENAMES = {
    files: {
        'migrations/1_create.sql': SHOPPER_POLICY_SQL,
        'migrations/2_rename.sql': `ALTER POLICY shopper_can_read_orders ON app.orders TO staff;
ALTER POLICY shopper_can_read_orders ON app.orders RENAME TO shopper_can_read_all;
ALTER POLICY shopper_can_read_all ON app.orders RENAME TO staff_can_read_orders;
`,
    },
    findings: [{ line: 2, rule: 'policy-name' }],
} as const;

// row level security
const PLANS_TABLE_SQL = 'CREATE TABLE plans (id int);\nALTER TABLE plans ENABLE ROW LEVEL SECURITY;\n';
export const POLICY_HISTORY_CASES = [
    {
        name: 'an explained open policy that a later migration gives roles',
        files: {
            [CHANGE_MIGRATION_PATH]: `${PLANS_TABLE_SQL}-- The catalog is public.
CREATE POLICY read_all ON plans USING (true);
`,
            'migrations/2_change.sql': 'ALTER POLICY read_all ON plans TO anon;\n',
        },
        findings: [],
    },
    {
        name: 'a policy that a later migration opens without a reason',
        files: {
            [CHANGE_MIGRATION_PATH]: `${PLANS_TABLE_SQL}CREATE POLICY reader ON plans TO anon USING (id = 1);
`,
            'migrations/2_change.sql': 'ALTER POLICY reader ON plans USING (true);\n',
        },
        findings: [{ file: 'migrations/2_change.sql', line: 1, rule: 'open-policy' }],
    },
    {
        name: 'a policy that a later CRLF migration opens with a reason',
        files: {
            [CHANGE_MIGRATION_PATH]: `${PLANS_TABLE_SQL}CREATE POLICY reader ON plans TO anon USING (id = 1);
`.replaceAll('\n', '\r\n'),
            'migrations/2_change.sql': '-- The catalog is public.\r\nALTER POLICY reader ON plans USING (true);\r\n',
        },
        findings: [],
    },
    {
        name: 'a policy without roles whose USING a later migration changes',
        files: {
            [CHANGE_MIGRATION_PATH]: `${PLANS_TABLE_SQL}CREATE POLICY reader ON plans USING (id = 1);
`,
            'migrations/2_change.sql': 'ALTER POLICY reader ON plans USING (id = 2);\n',
        },
        findings: [{ file: CHANGE_MIGRATION_PATH, line: 3, rule: 'policy-without-roles' }],
    },
    {
        name: 'an identity call that a later change of roles leaves',
        files: {
            [CHANGE_MIGRATION_PATH]: `${PLANS_TABLE_SQL}CREATE POLICY own ON plans TO authenticated USING (id = auth.uid());
`,
            'migrations/2_change.sql': 'ALTER POLICY own ON plans TO anon, authenticated;\n',
        },
        findings: [{ file: CHANGE_MIGRATION_PATH, line: 3, rule: 'per-row-identity-call' }],
    },
    {
        name: 'an identity call that a later WITH CHECK leaves',
        files: {
            [CHANGE_MIGRATION_PATH]: `${PLANS_TABLE_SQL}CREATE POLICY own ON plans TO anon USING (id = auth.uid());
`,
            'migrations/2_change.sql': 'ALTER POLICY own ON plans WITH CHECK (true);\n',
        },
        findings: [
            { file: CHANGE_MIGRATION_PATH, line: 3, rule: 'per-row-identity-call' },
            { file: 'migrations/2_change.sql', line: 1, rule: 'open-policy' },
        ],
    },
    {
        name: 'an identity call in a later WITH CHECK',
        files: {
            [CHANGE_MIGRATION_PATH]: `${PLANS_TABLE_SQL}CREATE POLICY own ON plans TO authenticated USING (id = 1);
`,
            'migrations/2_change.sql': 'ALTER POLICY own ON plans WITH CHECK (id = auth.uid());\n',
        },
        findings: [{ file: 'migrations/2_change.sql', line: 1, rule: 'per-row-identity-call' }],
    },
    {
        name: 'a policy that a later migration renames, then gives roles',
        files: {
            [CHANGE_MIGRATION_PATH]: `${PLANS_TABLE_SQL}CREATE POLICY reader ON plans USING (id = 1);
`,
            'migrations/2_change.sql':
                'ALTER POLICY reader ON plans RENAME TO plan_reader;\nALTER POLICY plan_reader ON plans TO authenticated;\n',
        },
        findings: [],
    },
    {
        name: 'a policy that a later migration renames, then drops',
        files: {
            [CHANGE_MIGRATION_PATH]: `${PLANS_TABLE_SQL}CREATE POLICY reader ON plans USING (id = 1);
`,
            'migrations/2_change.sql':
                'ALTER POLICY reader ON plans RENAME TO plan_reader;\nDROP POLICY plan_reader ON plans;\n',
        },
        findings: [],
    },
    {
        name: 'a policy that a later migration drops and creates again',
        files: {
            [CHANGE_MIGRATION_PATH]: `${PLANS_TABLE_SQL}CREATE POLICY reader ON plans USING (id = auth.uid());
`,
            'migrations/2_change.sql':
                'DROP POLICY reader ON plans;\nCREATE POLICY reader ON plans TO authenticated USING (id = 1);\n',
        },
        findings: [],
    },
    {
        name: 'a policy whose table a later migration renames, then gives roles',
        files: {
            [CHANGE_MIGRATION_PATH]: `${PLANS_TABLE_SQL}CREATE POLICY reader ON plans USING (id = 1);
`,
            'migrations/2_change.sql':
                'ALTER TABLE plans RENAME TO tiers;\nALTER POLICY reader ON tiers TO authenticated;\n',
        },
        findings: [],
    },
    {
        name: 'a policy whose table a later migration moves, then gives roles',
        files: {
            [CHANGE_MIGRATION_PATH]: `${PLANS_TABLE_SQL}CREATE POLICY reader ON plans USING (id = 1);
`,
            'migrations/2_change.sql':
                'ALTER TABLE plans SET SCHEMA private;\nALTER POLICY reader ON private.plans TO authenticated;\n',
        },
        findings: [],
    },
    {
        name: 'a policy on a table of a schema that a later migration drops',
        files: {
            [CHANGE_MIGRATION_PATH]: `CREATE SCHEMA legacy;
CREATE TABLE legacy.plans (id uuid);
ALTER TABLE legacy.plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY own ON legacy.plans TO authenticated USING (id = auth.uid());
`,
            'migrations/2_change.sql': 'DROP SCHEMA legacy CASCADE;\n',
        },
        findings: [],
    },
    {
        name: 'a table whose row level security a later migration disables',
        files: {
            [CHANGE_MIGRATION_PATH]: PLANS_TABLE_SQL,
            'migrations/2_change.sql': 'ALTER TABLE plans DISABLE ROW LEVEL SECURITY;\n',
        },
        findings: [{ file: CHANGE_MIGRATION_PATH, line: 1, rule: 'row-security' }],
    },
    {
        name: 'a table that a later migration drops and creates again without row level security',
        files: {
            [CHANGE_MIGRATION_PATH]: PLANS_TABLE_SQL,
            'migrations/2_change.sql': 'DROP TABLE plans;\nCREATE TABLE plans (id int);\n',
        },
        findings: [{ file: 'migrations/2_change.sql', line: 2, rule: 'row-security' }],
    },
    {
        name: 'a table with row level security that a later migration moves into a client schema',
        files: {
            [CHANGE_MIGRATION_PATH]:
                'CREATE TABLE private.plans (id int);\nALTER TABLE private.plans ENABLE ROW LEVEL SECURITY;\n',
            'migrations/2_change.sql': 'ALTER TABLE private.plans SET SCHEMA public;\n',
        },
        findings: [],
    },
] as const;
export const PUBLIC_CLIENT_SCHEMA = '[postgres]\nclient_schemas = ["public"]\n';
