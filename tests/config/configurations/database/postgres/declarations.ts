// definer search path
export const DEFINER_FUNCTION_SQL =
    'CREATE FUNCTION grant_access() RETURNS void LANGUAGE sql SECURITY DEFINER AS $$ SELECT 1 $$;\n';
export const DEFINER_PATH_MESSAGES = [
    {
        clause: 'SET search_path = app, "$user"',
        message:
            "This SECURITY DEFINER function sets search_path = 'app', '$user', where other roles can create the objects it uses. Set search_path = '' and qualify every name inside it.",
    },
    {
        clause: 'SET search_path FROM CURRENT',
        message:
            "This SECURITY DEFINER function takes its search_path FROM CURRENT, so the session that runs the migration chooses it. Set search_path = '' and qualify every name inside it.",
    },
] as const;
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
    { change: 'SET search_path = public', initial: "SECURITY DEFINER SET search_path = ''", unsafe: true },
    { change: 'SET search_path = app', initial: 'SECURITY DEFINER', unsafe: false },
] as const;

// function declarations
export const DECLARATION_PASSES = [
    {
        name: 'a function repaired by ALTER FUNCTION in a later migration',
        migrations: [
            'CREATE FUNCTION app.label(p int) RETURNS text LANGUAGE sql AS $$ SELECT p::text $$;\n',
            "ALTER FUNCTION app.label(int) SET search_path = '';\nALTER FUNCTION app.label(int) IMMUTABLE;\n",
        ],
    },
    {
        name: 'a trigger function without a volatility',
        migrations: [
            "CREATE FUNCTION app.touch() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$ BEGIN RETURN NEW; END $$;\n",
        ],
    },
    {
        name: 'a function whose search_path holds only pg_catalog and pg_temp',
        migrations: [
            'CREATE FUNCTION app.count_items() RETURNS bigint LANGUAGE sql STABLE SET search_path TO pg_catalog, pg_temp AS $$ SELECT count(*) FROM app.items $$;\n',
        ],
    },
    {
        name: 'a scalar SQL function that the planner inlines',
        migrations: ['CREATE FUNCTION app.label(p int) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT p::text $$;\n'],
    },
    {
        name: 'a SQL function that the planner inlines once ALTER FUNCTION resets its settings',
        migrations: [
            "CREATE FUNCTION app.label(p int) RETURNS text LANGUAGE sql IMMUTABLE SET work_mem = '1MB' AS $$ SELECT p::text $$;\n",
            'ALTER FUNCTION app.label(int) RESET ALL;\n',
        ],
    },
    {
        name: 'a set-returning SQL function that the planner inlines',
        migrations: [
            'CREATE FUNCTION app.list_ids(p int) RETURNS TABLE (id bigint) LANGUAGE sql STABLE AS $$ SELECT x.id FROM app.items AS x WHERE x.n = p $$;\n',
        ],
    },
    {
        name: 'functions with a SQL-standard body, whose names Postgres resolves when it creates them',
        migrations: [
            'CREATE FUNCTION app.one() RETURNS int LANGUAGE sql IMMUTABLE RETURN 1;\nCREATE FUNCTION app.total() RETURNS bigint LANGUAGE sql STABLE BEGIN ATOMIC SELECT count(*) FROM app.items; END;\n',
        ],
    },
    {
        name: 'a procedure that commits, which takes no SET clause and no volatility',
        migrations: [
            'CREATE PROCEDURE app.archive() LANGUAGE plpgsql AS $$ BEGIN DELETE FROM app.items; COMMIT; END $$;\n',
        ],
    },
    {
        name: 'a SECURITY DEFINER function, whose search_path postgres/definer-search-path checks',
        migrations: [
            'CREATE FUNCTION app.grant_it() RETURNS void LANGUAGE sql SECURITY DEFINER VOLATILE AS $$ SELECT 1 $$;\n',
        ],
    },
    {
        name: 'SECURITY DEFINER functions whose search_path names public or comes FROM CURRENT, which postgres/definer-search-path reports',
        migrations: [
            'CREATE FUNCTION app.grant_it() RETURNS void LANGUAGE sql SECURITY DEFINER VOLATILE SET search_path = public AS $$ SELECT 1 $$;\nCREATE FUNCTION app.grant_all() RETURNS void LANGUAGE sql SECURITY DEFINER VOLATILE SET search_path FROM CURRENT AS $$ SELECT 1 $$;\n',
        ],
    },
] as const;
export const DECLARATION_REPORTS = [
    {
        name: 'a function without search_path and without volatility',
        sql: 'CREATE FUNCTION app.count_items() RETURNS bigint LANGUAGE sql AS $$ SELECT count(*) FROM app.items $$;\n',
        rules: ['search-path', 'volatility'],
    },
    {
        name: 'a SQL function that a later ALTER FUNCTION makes STRICT, which the planner does not inline',
        sql: 'CREATE FUNCTION app.label(p int) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT p::text $$;\nALTER FUNCTION app.label(int) STRICT;\n',
        rules: ['search-path'],
    },
    {
        name: 'a STRICT set-returning SQL function, which the planner does not inline',
        sql: 'CREATE FUNCTION app.list_ids(p int) RETURNS SETOF bigint LANGUAGE sql STABLE STRICT AS $$ SELECT x.id FROM app.items AS x WHERE x.n = p $$;\n',
        rules: ['search-path'],
    },
    {
        name: 'a scalar SQL function with a subquery, which the planner does not inline',
        sql: 'CREATE FUNCTION app.next_n(p int) RETURNS int LANGUAGE sql STABLE AS $$ SELECT (SELECT max(x.n) FROM app.items AS x) + p $$;\n',
        rules: ['search-path'],
    },
    {
        name: 'a scalar SQL function with a SET clause of another setting, which the planner does not inline',
        sql: "CREATE FUNCTION app.label(p int) RETURNS text LANGUAGE sql IMMUTABLE SET work_mem = '1MB' AS $$ SELECT p::text $$;\n",
        rules: ['search-path'],
    },
    {
        name: 'a VOLATILE set-returning SQL function, which the planner does not inline',
        sql: 'CREATE FUNCTION app.list_ids() RETURNS TABLE (id bigint) LANGUAGE sql VOLATILE AS $$ SELECT x.id FROM app.items AS x $$;\n',
        rules: ['search-path'],
    },
    {
        name: 'a procedure without search_path that does not commit, which needs no volatility',
        sql: 'CREATE PROCEDURE app.archive() LANGUAGE plpgsql AS $$ BEGIN DELETE FROM app.items; END $$;\n',
        rules: ['search-path'],
    },
    {
        name: 'a function that copies its search_path FROM CURRENT',
        sql: 'CREATE FUNCTION app.label(p int) RETURNS text LANGUAGE sql IMMUTABLE SET search_path FROM CURRENT AS $$ SELECT p::text $$;\n',
        rules: ['search-path'],
    },
    {
        name: 'a SECURITY DEFINER function whose search_path names a schema that postgres/definer-search-path accepts',
        sql: 'CREATE FUNCTION app.grant_it() RETURNS void LANGUAGE sql SECURITY DEFINER VOLATILE SET search_path = app AS $$ SELECT 1 $$;\n',
        rules: ['search-path'],
    },
] as const;
export const SCHEMA_PATH_REPORT = {
    sql: 'CREATE FUNCTION app.count_items() RETURNS bigint LANGUAGE sql STABLE SET search_path = app, pg_temp AS $$ SELECT count(*) FROM items $$;\n',
    message:
        "app.count_items sets search_path = 'app', 'pg_temp'. Set search_path = '' and qualify every name in the body, or run ALTER FUNCTION ... SET search_path = '' in a new migration.",
} as const;
