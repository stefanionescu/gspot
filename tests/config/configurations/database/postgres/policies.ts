// policy names
export const POLICY_NAME_CASES = [
    {
        name: 'a role, its action, and the table it guards',
        sql: 'CREATE POLICY shopper_can_read_orders ON app.orders FOR SELECT TO shopper USING (true);\n',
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

// row level security
const PLANS_TABLE_SQL = 'CREATE TABLE plans (id int);\nALTER TABLE plans ENABLE ROW LEVEL SECURITY;\n';
export const POLICY_HISTORY_CASES = [
    {
        name: 'an explained open policy that a later migration gives roles',
        migrations: [
            `${PLANS_TABLE_SQL}-- The catalog is public.
CREATE POLICY read_all ON plans USING (true);
`,
            'ALTER POLICY read_all ON plans TO anon;\n',
        ],
        findings: [],
    },
    {
        name: 'a policy that a later migration opens without a reason',
        migrations: [
            `${PLANS_TABLE_SQL}CREATE POLICY reader ON plans TO anon USING (id = 1);
`,
            'ALTER POLICY reader ON plans USING (true);\n',
        ],
        findings: [{ file: 'migrations/2_change.sql', line: 1, rule: 'open-policy' }],
    },
    {
        name: 'a policy that a later CRLF migration opens with a reason',
        migrations: [
            `${PLANS_TABLE_SQL}CREATE POLICY reader ON plans TO anon USING (id = 1);
`.replaceAll('\n', '\r\n'),
            '-- The catalog is public.\r\nALTER POLICY reader ON plans USING (true);\r\n',
        ],
        findings: [],
    },
    {
        name: 'a policy without roles whose USING a later migration changes',
        migrations: [
            `${PLANS_TABLE_SQL}CREATE POLICY reader ON plans USING (id = 1);
`,
            'ALTER POLICY reader ON plans USING (id = 2);\n',
        ],
        findings: [{ file: 'migrations/1_change.sql', line: 3, rule: 'policy-without-roles' }],
    },
    {
        name: 'an identity call that a later change of roles leaves',
        migrations: [
            `${PLANS_TABLE_SQL}CREATE POLICY own ON plans TO authenticated USING (id = auth.uid());
`,
            'ALTER POLICY own ON plans TO anon, authenticated;\n',
        ],
        findings: [{ file: 'migrations/1_change.sql', line: 3, rule: 'per-row-identity-call' }],
    },
    {
        name: 'an identity call that a later WITH CHECK leaves',
        migrations: [
            `${PLANS_TABLE_SQL}CREATE POLICY own ON plans TO anon USING (id = auth.uid());
`,
            'ALTER POLICY own ON plans WITH CHECK (true);\n',
        ],
        findings: [{ file: 'migrations/1_change.sql', line: 3, rule: 'per-row-identity-call' }],
    },
    {
        name: 'an identity call in a later WITH CHECK',
        migrations: [
            `${PLANS_TABLE_SQL}CREATE POLICY own ON plans TO authenticated USING (id = 1);
`,
            'ALTER POLICY own ON plans WITH CHECK (id = auth.uid());\n',
        ],
        findings: [{ file: 'migrations/2_change.sql', line: 1, rule: 'per-row-identity-call' }],
    },
    {
        name: 'a policy that a later migration renames, then gives roles',
        migrations: [
            `${PLANS_TABLE_SQL}CREATE POLICY reader ON plans USING (id = 1);
`,
            'ALTER POLICY reader ON plans RENAME TO plan_reader;\nALTER POLICY plan_reader ON plans TO authenticated;\n',
        ],
        findings: [],
    },
    {
        name: 'a policy that a later migration renames, then drops',
        migrations: [
            `${PLANS_TABLE_SQL}CREATE POLICY reader ON plans USING (id = 1);
`,
            'ALTER POLICY reader ON plans RENAME TO plan_reader;\nDROP POLICY plan_reader ON plans;\n',
        ],
        findings: [],
    },
    {
        name: 'a policy that a later migration drops and creates again',
        migrations: [
            `${PLANS_TABLE_SQL}CREATE POLICY reader ON plans USING (id = auth.uid());
`,
            'DROP POLICY reader ON plans;\nCREATE POLICY reader ON plans TO authenticated USING (id = 1);\n',
        ],
        findings: [],
    },
    {
        name: 'a policy whose table a later migration renames, then gives roles',
        migrations: [
            `${PLANS_TABLE_SQL}CREATE POLICY reader ON plans USING (id = 1);
`,
            'ALTER TABLE plans RENAME TO tiers;\nALTER POLICY reader ON tiers TO authenticated;\n',
        ],
        findings: [],
    },
    {
        name: 'a policy whose table a later migration moves, then gives roles',
        migrations: [
            `${PLANS_TABLE_SQL}CREATE POLICY reader ON plans USING (id = 1);
`,
            'ALTER TABLE plans SET SCHEMA private;\nALTER POLICY reader ON private.plans TO authenticated;\n',
        ],
        findings: [],
    },
    {
        name: 'a policy on a table of a schema that a later migration drops',
        migrations: [
            `CREATE SCHEMA legacy;
CREATE TABLE legacy.plans (id uuid);
ALTER TABLE legacy.plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY own ON legacy.plans TO authenticated USING (id = auth.uid());
`,
            'DROP SCHEMA legacy CASCADE;\n',
        ],
        findings: [],
    },
    {
        name: 'a table whose row level security a later migration disables',
        migrations: [PLANS_TABLE_SQL, 'ALTER TABLE plans DISABLE ROW LEVEL SECURITY;\n'],
        findings: [{ file: 'migrations/1_change.sql', line: 1, rule: 'row-security' }],
    },
    {
        name: 'a table that a later migration drops and creates again without row level security',
        migrations: [PLANS_TABLE_SQL, 'DROP TABLE plans;\nCREATE TABLE plans (id int);\n'],
        findings: [{ file: 'migrations/2_change.sql', line: 2, rule: 'row-security' }],
    },
    {
        name: 'a table with row level security that a later migration moves into a client schema',
        migrations: [
            'CREATE TABLE private.plans (id int);\nALTER TABLE private.plans ENABLE ROW LEVEL SECURITY;\n',
            'ALTER TABLE private.plans SET SCHEMA public;\n',
        ],
        findings: [],
    },
] as const;
