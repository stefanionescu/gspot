const DEFINER_PROMOTE_SQL =
    "CREATE FUNCTION app.promote(p uuid) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT 1 $$;\n";
const INVOKER_LABEL_SQL =
    "CREATE FUNCTION app.label(p int) RETURNS text LANGUAGE sql STABLE SET search_path = '' AS $$ SELECT p::text $$;\n";
const SWEEP_PROCEDURE_SQL = "CREATE PROCEDURE app.sweep() LANGUAGE sql SET search_path = '' AS $$ SELECT 1 $$;\n";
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
        name: 'a revoke from PUBLIC that spells the argument type of the function another way',
        migrations: [
            "CREATE FUNCTION app.rank(p integer) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT 1 $$;\n",
            'REVOKE EXECUTE ON FUNCTION app.rank(int4) FROM PUBLIC;\n',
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
    {
        name: 'a grant to the current user on a trigger function',
        migrations: [
            "CREATE FUNCTION app.touch() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$ BEGIN RETURN NEW; END $$;\nGRANT EXECUTE ON FUNCTION app.touch() TO CURRENT_USER;\n",
        ],
        findings: [{ file: 'migrations/1_change.sql', line: 2, rule: 'trigger-execute-grant' }],
    },
    {
        name: 'a SECURITY DEFINER function that a later migration renames, then revokes from PUBLIC',
        migrations: [
            DEFINER_PROMOTE_SQL,
            'ALTER FUNCTION app.promote(uuid) RENAME TO elevate;\nREVOKE EXECUTE ON FUNCTION app.elevate(uuid) FROM PUBLIC;\n',
        ],
        findings: [],
    },
    {
        name: 'a SECURITY DEFINER function that a later migration drops by its name alone',
        migrations: [DEFINER_PROMOTE_SQL, 'DROP FUNCTION app.promote;\n'],
        findings: [],
    },
    {
        name: 'a SECURITY DEFINER function in a schema that a later migration drops',
        migrations: [DEFINER_PROMOTE_SQL, 'DROP SCHEMA app CASCADE;\n'],
        findings: [],
    },
    {
        name: 'a SECURITY DEFINER function that a later DROP ROUTINE drops',
        migrations: [DEFINER_PROMOTE_SQL, 'DROP ROUTINE app.promote(uuid);\n'],
        findings: [],
    },
    {
        name: 'a SECURITY DEFINER procedure that a later migration drops by its name alone',
        migrations: [
            "CREATE PROCEDURE app.sweep() LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT 1 $$;\n",
            'DROP PROCEDURE app.sweep;\n',
        ],
        findings: [],
    },
    {
        name: 'a SECURITY DEFINER function that a later migration moves to another schema, then revokes from PUBLIC',
        migrations: [
            DEFINER_PROMOTE_SQL,
            'ALTER FUNCTION app.promote(uuid) SET SCHEMA admin;\nREVOKE EXECUTE ON FUNCTION admin.promote(uuid) FROM PUBLIC;\n',
        ],
        findings: [],
    },
    {
        name: 'a later revoke of the grant option alone from PUBLIC',
        migrations: [
            DEFINER_PROMOTE_SQL,
            'REVOKE GRANT OPTION FOR EXECUTE ON FUNCTION app.promote(uuid) FROM PUBLIC;\n',
        ],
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
        migrations: [`${SWEEP_PROCEDURE_SQL}REVOKE ALL ON PROCEDURE app.sweep() FROM PUBLIC;\n`],
        findings: [],
    },
    {
        name: 'an invoker function revoked from PUBLIC at level all',
        level: 'all',
        migrations: [INVOKER_LABEL_SQL, 'REVOKE EXECUTE ON FUNCTION app.label(int) FROM PUBLIC;\n'],
        findings: [],
    },
] as const;
export const RENAMED_DEFINER_GRANTS = {
    files: {
        'migrations/1_change.sql': DEFINER_PROMOTE_SQL,
        'migrations/2_change.sql': 'ALTER FUNCTION app.promote(uuid) RENAME TO elevate;\n',
    },
    findings: [
        {
            file: 'migrations/1_change.sql',
            line: 1,
            rule: 'public-execute',
            message:
                'PUBLIC can run app.elevate, a SECURITY DEFINER function. Revoke EXECUTE from PUBLIC, then grant it to the roles that call it.',
        },
    ],
};
