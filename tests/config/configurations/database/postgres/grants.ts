const DEFINER_PROMOTE_SQL =
    "CREATE FUNCTION app.promote(p uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT 1 $$;\n";
const INVOKER_LABEL_SQL =
    "CREATE FUNCTION app.label(p int) RETURNS text LANGUAGE sql STABLE SET search_path = '' AS $$ SELECT p::text $$;\n";
const SWEEP_PROCEDURE_SQL = "CREATE PROCEDURE app.sweep() LANGUAGE sql SET search_path = '' AS $$ SELECT 1 $$;\n";
export const CALLER_GRANT_CASES = [
    {
        name: 'a SECURITY DEFINER function that PUBLIC can run',
        files: { 'migrations/1_change.sql': DEFINER_PROMOTE_SQL },
        findings: [{ file: 'migrations/1_change.sql', line: 1, rule: 'public-execute' }],
    },
    {
        name: 'a revoke from PUBLIC on the function',
        files: {
            'migrations/1_change.sql': DEFINER_PROMOTE_SQL,
            'migrations/2_change.sql':
                'REVOKE EXECUTE ON FUNCTION app.promote(uuid) FROM PUBLIC;\nGRANT EXECUTE ON FUNCTION app.promote(uuid) TO admin;\n',
        },
        findings: [],
    },
    {
        name: 'a revoke from PUBLIC that spells the argument type of the function another way',
        files: {
            'migrations/1_change.sql':
                "CREATE FUNCTION app.rank(p integer) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT 1 $$;\n",
            'migrations/2_change.sql': 'REVOKE EXECUTE ON FUNCTION app.rank(int4) FROM PUBLIC;\n',
        },
        findings: [],
    },
    {
        name: 'a revoke from PUBLIC on every function of the schema',
        files: {
            'migrations/1_change.sql': DEFINER_PROMOTE_SQL,
            'migrations/2_change.sql': 'REVOKE ALL ON ALL FUNCTIONS IN SCHEMA app FROM PUBLIC;\n',
        },
        findings: [],
    },
    {
        name: 'default privileges that revoke EXECUTE before the function exists',
        files: {
            'migrations/1_change.sql': 'ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;\n',
            'migrations/2_change.sql': DEFINER_PROMOTE_SQL,
        },
        findings: [],
    },
    {
        name: 'a later grant to PUBLIC',
        files: {
            'migrations/1_change.sql': DEFINER_PROMOTE_SQL,
            'migrations/2_change.sql':
                'REVOKE EXECUTE ON FUNCTION app.promote(uuid) FROM PUBLIC;\nGRANT EXECUTE ON FUNCTION app.promote(uuid) TO PUBLIC;\n',
        },
        findings: [{ file: 'migrations/1_change.sql', line: 1, rule: 'public-execute' }],
    },
    {
        name: 'a grant on a trigger function',
        files: {
            'migrations/1_change.sql':
                "CREATE FUNCTION app.touch() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$ BEGIN RETURN NEW; END $$;\nGRANT EXECUTE ON FUNCTION app.touch() TO authenticated;\n",
        },
        findings: [{ file: 'migrations/1_change.sql', line: 2, rule: 'trigger-execute-grant' }],
    },
    {
        name: 'a SECURITY DEFINER function that a later migration renames, then revokes from PUBLIC',
        files: {
            'migrations/1_change.sql': DEFINER_PROMOTE_SQL,
            'migrations/2_change.sql':
                'ALTER FUNCTION app.promote(uuid) RENAME TO elevate;\nREVOKE EXECUTE ON FUNCTION app.elevate(uuid) FROM PUBLIC;\n',
        },
        findings: [],
    },
    {
        name: 'a SECURITY DEFINER function that a later migration drops by its name alone',
        files: {
            'migrations/1_change.sql': DEFINER_PROMOTE_SQL,
            'migrations/2_change.sql': 'DROP FUNCTION app.promote;\n',
        },
        findings: [],
    },
    {
        name: 'a SECURITY DEFINER function in a schema that a later migration drops',
        files: {
            'migrations/1_change.sql': DEFINER_PROMOTE_SQL,
            'migrations/2_change.sql': 'DROP SCHEMA app CASCADE;\n',
        },
        findings: [],
    },
    {
        name: 'a SECURITY DEFINER function that a later DROP ROUTINE drops',
        files: {
            'migrations/1_change.sql': DEFINER_PROMOTE_SQL,
            'migrations/2_change.sql': 'DROP ROUTINE app.promote(uuid);\n',
        },
        findings: [],
    },
    {
        name: 'a SECURITY DEFINER procedure that a later migration drops by its name alone',
        files: {
            'migrations/1_change.sql':
                "CREATE PROCEDURE app.sweep() LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT 1 $$;\n",
            'migrations/2_change.sql': 'DROP PROCEDURE app.sweep;\n',
        },
        findings: [],
    },
    {
        name: 'a SECURITY DEFINER function that a later migration moves to another schema, then revokes from PUBLIC',
        files: {
            'migrations/1_change.sql': DEFINER_PROMOTE_SQL,
            'migrations/2_change.sql':
                'ALTER FUNCTION app.promote(uuid) SET SCHEMA admin;\nREVOKE EXECUTE ON FUNCTION admin.promote(uuid) FROM PUBLIC;\n',
        },
        findings: [],
    },
    {
        name: 'a later revoke of the grant option alone from PUBLIC',
        files: {
            'migrations/1_change.sql': DEFINER_PROMOTE_SQL,
            'migrations/2_change.sql': 'REVOKE GRANT OPTION FOR EXECUTE ON FUNCTION app.promote(uuid) FROM PUBLIC;\n',
        },
        findings: [{ file: 'migrations/1_change.sql', line: 1, rule: 'public-execute' }],
    },
] as const;
export const CHILD_SCOPE_GRANTS = {
    files: {
        'app/migrations/V1_before.sql': 'GRANT ALL ON TABLE before_table TO authenticated;\n',
        'app/migrations/V2_at.sql': 'GRANT ALL ON TABLE at_table TO authenticated;\n',
        'app/migrations/V3_after.sql': 'GRANT ALL ON TABLE after_table TO authenticated;\n',
    },
    findings: [{ file: 'app/migrations/V3_after.sql', line: 1, rule: 'grant-all' }],
};
export const GRANT_ALL_STATEMENTS = {
    files: {
        'migrations/1_grants.sql': `GRANT ALL ON TABLE orders TO app_reader;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO app_reader;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO app_reader;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM app_reader;
`,
    },
    findings: [
        { file: 'migrations/1_grants.sql', line: 1, rule: 'grant-all' },
        { file: 'migrations/1_grants.sql', line: 2, rule: 'grant-all' },
    ],
};
export const GRANT_MESSAGE_CASES = [
    {
        name: 'a SECURITY DEFINER function by the name that a later migration gives it',
        files: {
            'migrations/1_change.sql': DEFINER_PROMOTE_SQL,
            'migrations/2_change.sql': 'ALTER FUNCTION app.promote(uuid) RENAME TO elevate;\n',
        },
        findings: [
            {
                file: 'migrations/1_change.sql',
                line: 1,
                rule: 'public-execute',
                fingerprint: 'app.elevate(uuid)',
                message:
                    'app.elevate(uuid) is a SECURITY DEFINER function that PUBLIC can run. Revoke EXECUTE from PUBLIC, then grant it to the roles that call it.',
            },
        ],
    },
    {
        name: 'the role of a grant to the current user on a trigger function',
        files: {
            'migrations/1_change.sql':
                "CREATE FUNCTION app.touch() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$ BEGIN RETURN NEW; END $$;\nGRANT EXECUTE ON FUNCTION app.touch() TO CURRENT_USER;\n",
        },
        findings: [
            {
                file: 'migrations/1_change.sql',
                line: 2,
                rule: 'trigger-execute-grant',
                fingerprint: 'app.touch()',
                message:
                    'app.touch() is a trigger function, which needs no EXECUTE grant: its trigger runs it. Revoke the grant to current_user.',
            },
        ],
    },
] as const;
export const INVOKER_LABEL_FINDING = {
    sql: INVOKER_LABEL_SQL,
    fingerprint: 'app.label(int4)',
    message:
        'app.label(int4) is a function that PUBLIC can run. Revoke EXECUTE from PUBLIC, then grant it to the roles that call it.',
} as const;
export const PUBLIC_LEVEL_CASES = [
    {
        name: 'an invoker function without a revoke at level basic',
        level: 'basic',
        files: { 'migrations/1_change.sql': INVOKER_LABEL_SQL },
        findings: [],
    },
    {
        name: 'an invoker function without a revoke at level all',
        level: 'all',
        files: { 'migrations/1_change.sql': INVOKER_LABEL_SQL },
        findings: [{ file: 'migrations/1_change.sql', line: 1, rule: 'public-execute' }],
    },
    {
        name: 'a procedure revoked from PUBLIC at level all',
        level: 'all',
        files: {
            'migrations/1_change.sql': `${SWEEP_PROCEDURE_SQL}REVOKE ALL ON PROCEDURE app.sweep() FROM PUBLIC;\n`,
        },
        findings: [],
    },
    {
        name: 'an invoker function revoked from PUBLIC at level all',
        level: 'all',
        files: {
            'migrations/1_change.sql': INVOKER_LABEL_SQL,
            'migrations/2_change.sql': 'REVOKE EXECUTE ON FUNCTION app.label(int) FROM PUBLIC;\n',
        },
        findings: [],
    },
] as const;
