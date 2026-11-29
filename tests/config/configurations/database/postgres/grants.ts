import { BANNER_LINE } from '#tests/config/configurations/database/postgres/layout.ts';

// grant order
const GRANTS_BANNER = `${BANNER_LINE}\n-- Grants\n${BANNER_LINE}\n\n`;
const PRICED_TABLE_SQL = `${BANNER_LINE}\n-- Tables\n${BANNER_LINE}\n\nCREATE TABLE app.items (id uuid, name text, price int);\n\n`;
export const GRANT_ORDER_CASES = [
    {
        name: 'a function revoke below a function grant',
        migrations: [
            `${GRANTS_BANNER}GRANT EXECUTE ON FUNCTION app.one() TO reader;\n\nREVOKE ALL ON FUNCTION app.two() FROM public;\n`,
        ],
        findings: [{ rule: 'grant-order', text: 'app.two' }],
    },
    {
        name: 'a table grant below a function revoke',
        migrations: [
            `${GRANTS_BANNER}REVOKE ALL ON FUNCTION app.one() FROM public;\n\nGRANT SELECT ON TABLE app.items TO reader;\n`,
        ],
        findings: [{ rule: 'grant-order', text: 'GRANT SELECT' }],
    },
    {
        name: 'privileges of one grant out of order',
        migrations: [`${GRANTS_BANNER}GRANT UPDATE, SELECT ON TABLE app.items TO editor;\n`],
        findings: [{ rule: 'privilege-order', text: 'GRANT UPDATE, SELECT' }],
    },
    {
        name: 'a grant on a table below a grant whose first privilege comes later',
        migrations: [
            `${GRANTS_BANNER}GRANT UPDATE (name) ON TABLE app.items TO editor;\nGRANT SELECT ON TABLE app.items TO editor;\n`,
        ],
        findings: [{ rule: 'privilege-order', text: 'GRANT SELECT' }],
    },
    {
        name: 'columns out of the order of their table',
        migrations: [`${PRICED_TABLE_SQL}${GRANTS_BANNER}GRANT SELECT (name, id) ON TABLE app.items TO reader;\n`],
        findings: [{ rule: 'column-order', text: 'GRANT SELECT (name, id)' }],
    },
    {
        name: 'columns out of the order of a table from another migration',
        migrations: [PRICED_TABLE_SQL, `${GRANTS_BANNER}GRANT UPDATE (price, name) ON TABLE app.items TO editor;\n`],
        findings: [{ rule: 'column-order', text: 'GRANT UPDATE (price, name)' }],
    },
    {
        name: 'a revoke shorter than the one above it',
        migrations: [
            `${GRANTS_BANNER}REVOKE ALL ON FUNCTION app.longer_name() FROM public;\nREVOKE ALL ON FUNCTION app.a() FROM public;\n`,
        ],
        findings: [{ rule: 'length-order', text: 'app.a()' }],
    },
] as const;
export const GRANT_RUNS_SORTED_SQL = `${GRANTS_BANNER}REVOKE ALL ON FUNCTION app.a() FROM public;
REVOKE ALL ON FUNCTION app.longer_name() FROM public;
-- The readers call these.
REVOKE ALL ON FUNCTION app.b() FROM public;
REVOKE ALL ON FUNCTION app.middle(
    integer
) FROM public;
`;
export const GRANT_RUNS_SQL = `${GRANTS_BANNER}REVOKE ALL ON FUNCTION app.longer_name() FROM public;
REVOKE ALL ON FUNCTION app.a() FROM public;
-- The readers call these.
REVOKE ALL ON FUNCTION app.middle(
    integer
) FROM public;
REVOKE ALL ON FUNCTION app.b() FROM public;
`;
export const GRANT_ORDER_PASSES = [
    {
        name: 'a Grants section in order',
        migrations: [
            `${PRICED_TABLE_SQL}${GRANTS_BANNER}GRANT USAGE ON SCHEMA app TO reader;\n\nGRANT SELECT (id, name) ON TABLE app.items TO reader;\nGRANT SELECT, UPDATE (name, price) ON TABLE app.items TO editor;\n\nREVOKE ALL ON FUNCTION app.a() FROM public;\nREVOKE ALL ON FUNCTION app.bb() FROM public;\n\nGRANT EXECUTE ON FUNCTION app.a() TO reader;\n`,
        ],
    },
    {
        name: 'a comment that splits a run',
        migrations: [
            `${GRANTS_BANNER}REVOKE ALL ON FUNCTION app.longer_name() FROM public;\n-- The readers call this one.\nREVOKE ALL ON FUNCTION app.a() FROM public;\n`,
        ],
    },
    {
        name: 'a revoke on several lines measured as one line',
        migrations: [
            `${GRANTS_BANNER}REVOKE ALL ON FUNCTION app.a() FROM public;\nREVOKE ALL ON FUNCTION app.bb(\n    integer\n) FROM public;\n`,
        ],
    },
] as const;

// grants
const DEFINER_PROMOTE_SQL =
    "CREATE FUNCTION app.promote(p uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT 1 $$;\n";
export const CALLER_GRANT_CASES = [
    {
        name: 'a SECURITY DEFINER function that PUBLIC can run',
        migrations: [DEFINER_PROMOTE_SQL],
        findings: [{ file: 'migrations/1_change.sql', line: 1, rule: 'public-execute' }],
    },
    {
        name: 'a revoke from PUBLIC on the function',
        migrations: [
            DEFINER_PROMOTE_SQL,
            'REVOKE EXECUTE ON FUNCTION app.promote(uuid) FROM PUBLIC;\nGRANT EXECUTE ON FUNCTION app.promote(uuid) TO admin;\n',
        ],
        findings: [],
    },
    {
        name: 'a revoke from PUBLIC on every function of the schema',
        migrations: [DEFINER_PROMOTE_SQL, 'REVOKE ALL ON ALL FUNCTIONS IN SCHEMA app FROM PUBLIC;\n'],
        findings: [],
    },
    {
        name: 'default privileges that revoke EXECUTE before the function exists',
        migrations: ['ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;\n', DEFINER_PROMOTE_SQL],
        findings: [],
    },
    {
        name: 'a later grant to PUBLIC',
        migrations: [
            DEFINER_PROMOTE_SQL,
            'REVOKE EXECUTE ON FUNCTION app.promote(uuid) FROM PUBLIC;\nGRANT EXECUTE ON FUNCTION app.promote(uuid) TO PUBLIC;\n',
        ],
        findings: [{ file: 'migrations/1_change.sql', line: 1, rule: 'public-execute' }],
    },
    {
        name: 'a grant on a trigger function',
        migrations: [
            "CREATE FUNCTION app.touch() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$ BEGIN RETURN NEW; END $$;\nGRANT EXECUTE ON FUNCTION app.touch() TO authenticated;\n",
        ],
        findings: [{ file: 'migrations/1_change.sql', line: 2, rule: 'trigger-execute-grant' }],
    },
] as const;
const INVOKER_LABEL_SQL =
    "CREATE FUNCTION app.label(p int) RETURNS text LANGUAGE sql STABLE SET search_path = '' AS $$ SELECT p::text $$;\n";
export const PUBLIC_LEVEL_CASES = [
    {
        name: 'an invoker function without a revoke at level basic',
        level: 'basic',
        migrations: [INVOKER_LABEL_SQL],
        findings: [],
    },
    {
        name: 'an invoker function without a revoke at level all',
        level: 'all',
        migrations: [INVOKER_LABEL_SQL],
        findings: [{ file: 'migrations/1_change.sql', line: 1, rule: 'public-execute' }],
    },
    {
        name: 'a procedure revoked from PUBLIC at level all',
        level: 'all',
        migrations: [
            "CREATE PROCEDURE app.sweep() LANGUAGE sql SET search_path = '' AS $$ SELECT 1 $$;\nREVOKE ALL ON PROCEDURE app.sweep() FROM PUBLIC;\n",
        ],
        findings: [],
    },
    {
        name: 'an invoker function revoked from PUBLIC at level all',
        level: 'all',
        migrations: [INVOKER_LABEL_SQL, 'REVOKE EXECUTE ON FUNCTION app.label(int) FROM PUBLIC;\n'],
        findings: [],
    },
] as const;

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
