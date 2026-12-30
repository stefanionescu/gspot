export const FUNCTION_REWRITES_ACCEPTED = [
    {
        name: 'clauses that only move, with SECURITY INVOKER written',
        before: "CREATE FUNCTION app.tune() RETURNS integer SET work_mem = '64MB' STABLE LANGUAGE sql RESET work_mem AS $$ SELECT 1 $$;\n",
        after: "CREATE FUNCTION app.tune() RETURNS integer LANGUAGE sql STABLE SECURITY INVOKER SET work_mem = '64MB' RESET work_mem AS $$ SELECT 1 $$;\n",
    },
] as const;
const TUNE_DEFINER_SQL =
    'CREATE FUNCTION app.tune() RETURNS integer LANGUAGE sql SECURITY DEFINER AS $$ SELECT 1 $$;\n';
const TUNE_INVOKER_SQL =
    'CREATE FUNCTION app.tune() RETURNS integer LANGUAGE sql SECURITY INVOKER AS $$ SELECT 1 $$;\n';
const TUNE_MEMORY_SQL =
    "CREATE FUNCTION app.tune() RETURNS integer LANGUAGE sql STABLE SET work_mem = '64MB' AS $$ SELECT 1 $$;\n";
export const FUNCTION_REWRITES_REFUSED = [
    {
        name: 'a dropped SET',
        before: TUNE_MEMORY_SQL,
        after: 'CREATE FUNCTION app.tune() RETURNS integer LANGUAGE sql STABLE AS $$ SELECT 1 $$;\n',
    },
    {
        name: 'a changed SET',
        before: TUNE_MEMORY_SQL,
        after: "CREATE FUNCTION app.tune() RETURNS integer LANGUAGE sql STABLE SET work_mem = '32MB' AS $$ SELECT 1 $$;\n",
    },
    {
        name: 'a dropped LANGUAGE',
        before: 'CREATE FUNCTION app.tune() RETURNS integer LANGUAGE sql STABLE AS $$ SELECT 1 $$;\n',
        after: 'CREATE FUNCTION app.tune() RETURNS integer STABLE AS $$ SELECT 1 $$;\n',
    },
    {
        name: 'a changed LANGUAGE',
        before: 'CREATE FUNCTION app.tune() RETURNS integer LANGUAGE sql STABLE AS $$ SELECT 1 $$;\n',
        after: 'CREATE FUNCTION app.tune() RETURNS integer LANGUAGE plpgsql STABLE AS $$ SELECT 1 $$;\n',
    },
    {
        name: 'SECURITY DEFINER turned into SECURITY INVOKER',
        before: TUNE_DEFINER_SQL,
        after: TUNE_INVOKER_SQL,
    },
    {
        name: 'SECURITY INVOKER written beside SECURITY DEFINER',
        before: TUNE_DEFINER_SQL,
        after: 'CREATE FUNCTION app.tune() RETURNS integer LANGUAGE sql SECURITY INVOKER SECURITY DEFINER AS $$ SELECT 1 $$;\n',
    },
    {
        name: 'a second SECURITY INVOKER',
        before: TUNE_INVOKER_SQL,
        after: 'CREATE FUNCTION app.tune() RETURNS integer LANGUAGE sql SECURITY INVOKER SECURITY INVOKER AS $$ SELECT 1 $$;\n',
    },
    {
        name: 'a RESET moved above its SET',
        before: "CREATE FUNCTION app.tune() RETURNS integer LANGUAGE sql SET work_mem = '64MB' RESET work_mem AS $$ SELECT 1 $$;\n",
        after: "CREATE FUNCTION app.tune() RETURNS integer LANGUAGE sql RESET work_mem SET work_mem = '64MB' AS $$ SELECT 1 $$;\n",
    },
] as const;
