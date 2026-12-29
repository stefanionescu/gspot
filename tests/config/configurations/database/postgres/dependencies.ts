// calling conventions
export const CALLS = `CREATE SCHEMA app;
CREATE TYPE app.code AS ENUM ('a','b');
CREATE FUNCTION app.rate(x int,y int DEFAULT 2) RETURNS int LANGUAGE sql RETURN x+y;
CREATE FUNCTION app.rate(x uuid) RETURNS int LANGUAGE sql RETURN 1;
CREATE FUNCTION app.add_all(VARIADIC args int[]) RETURNS int LANGUAGE sql RETURN cardinality(args);
CREATE FUNCTION app.echo(INOUT n int, OUT k text) LANGUAGE sql AS 'SELECT n, n::text';
CREATE FUNCTION app.rows(n int) RETURNS TABLE(k text) LANGUAGE sql AS 'SELECT n::text';
CREATE PROCEDURE app.flush(x int) LANGUAGE sql AS 'SELECT x';
CREATE FUNCTION app.lower(x int) RETURNS int LANGUAGE sql RETURN x;
SET search_path=app, public;`;
export const CALL_CASES = [
    { sql: 'SELECT rate(1),rate(y=>2,x=>1),rate(NULL::uuid),echo(1),rows(2);', expected: [] },
    { sql: 'SELECT add_all(1,2,3),add_all(VARIADIC ARRAY[1,2]); CALL flush(1);', expected: [] },
    { sql: "SELECT lower(1),lower('a'::text),pg_catalog.lower('a'::text);", expected: [] },
    { sql: 'SELECT rate(z=>2),rate(TRUE);', expected: ['wrong-signature', 'wrong-signature'] },
    { sql: 'SELECT flush(1); CALL rate(1);', expected: ['wrong-signature', 'wrong-signature'] },
    { sql: 'SELECT rate(NULL);', expected: ['needs-evidence'] },
    { sql: 'GRANT EXECUTE ON ROUTINE app.flush(int), app.rate(uuid) TO PUBLIC;', expected: [] },
    { sql: 'ALTER ROUTINE app.flush(int) RENAME TO apply; CALL app.apply(1);', expected: [] },
    { sql: 'DROP ROUTINE app.flush(int); CALL app.flush(1);', expected: ['missing-object'] },
    {
        sql: 'CREATE OPERATOR app.@@ (FUNCTION = pg_catalog.int4eq, LEFTARG = int, RIGHTARG = int, RESTRICT = eqsel, JOIN = eqjoinsel);',
        expected: [],
    },
    {
        sql: 'CREATE OPERATOR app.@@ (FUNCTION = pg_catalog.int4eq, LEFTARG = smallint, RIGHTARG = int);',
        expected: ['wrong-signature'],
    },
    { sql: 'CREATE OPERATOR app.!! (FUNCTION = app.flush, RIGHTARG = int);', expected: ['wrong-signature'] },
    { sql: 'GRANT EXECUTE ON FUNCTION app.rate TO PUBLIC;', expected: ['needs-evidence'] },
    { sql: 'GRANT EXECUTE ON FUNCTION app.rate() TO PUBLIC;', expected: ['wrong-signature'] },
    { sql: 'SELECT rate(random_input) FROM (VALUES (1)) AS src(random_input);', expected: ['needs-evidence'] },
    { sql: "SET search_path=''; SELECT rate(1),app.rate(2);", expected: ['missing-object'] },
    { sql: 'SET search_path="$user"; SELECT rate(1),app.rate(2);', expected: ['needs-evidence'] },
    { sql: 'SELECT pg_catalog.made_up(),auth.uid();', expected: ['missing-object', 'missing-object'] },
    { sql: 'SELECT pg_catalog.lower(42);', expected: ['wrong-signature'] },
    { sql: 'SELECT random(1, 10), array_ndims(ARRAY[1,2]), pg_get_functiondef(1::regprocedure);', expected: [] },
    {
        sql: 'SELECT random(TRUE, FALSE), array_ndims(), pg_get_functiondef(TRUE);',
        expected: ['wrong-signature', 'wrong-signature', 'wrong-signature'],
    },
    { sql: "SELECT jsonb_path_query_array('{}'::jsonb, '$'), starts_with('a','a');", expected: [] },
    {
        sql: "SELECT jsonb_path_query_array('{}'::jsonb), starts_with(1,2);",
        expected: ['wrong-signature', 'wrong-signature'],
    },
    {
        sql: 'CREATE FUNCTION sums(xs bigint[]) RETURNS bigint LANGUAGE sql RETURN 1; SELECT sums(ARRAY[NULL,2]),sums(ARRAY[TRUE]);',
        expected: ['wrong-signature'],
    },
    {
        sql: 'CREATE FUNCTION passthrough(x anyelement) RETURNS anyelement LANGUAGE sql RETURN x; SELECT rows(passthrough(1));',
        expected: [],
    },
    {
        sql: 'CREATE TABLE jobs(id int); SELECT j FROM jobs j FOR UPDATE OF j; SELECT * FROM absent x FOR UPDATE OF x;',
        expected: ['missing-object'],
    },
    {
        sql: 'CREATE TEMP TABLE jobs(id int); SELECT * FROM pg_temp.jobs; SET search_path=public; SELECT * FROM jobs; SELECT * FROM public.jobs;',
        expected: ['missing-object'],
    },
    {
        sql: 'CREATE FUNCTION pg_temp.only_here() RETURNS int LANGUAGE sql RETURN 1; SET search_path=pg_temp; SELECT only_here(),pg_temp.only_here();',
        expected: ['missing-object'],
    },
    {
        sql: 'SELECT plan(2); CREATE EXTENSION pgtap; SELECT plan(1),unknown_test();',
        expected: ['late-object', 'missing-object'],
    },
    {
        sql: 'CREATE FUNCTION app.choose(x int,y text DEFAULT NULL) RETURNS int LANGUAGE sql RETURN x; CREATE FUNCTION app.choose(x int,z bool DEFAULT NULL) RETURNS int LANGUAGE sql RETURN x; SELECT app.choose(1);',
        expected: ['needs-evidence'],
    },
];

// column types
export const COLUMN_TYPES = `CREATE SCHEMA "app.current";
SET search_path = "app.current", public;
CREATE TABLE items ("item.id" int);
CREATE FUNCTION lookup(p items."item.id"%TYPE) RETURNS "app.current".items."item.id"%TYPE LANGUAGE sql RETURN p;
CREATE FUNCTION consume(p int) RETURNS int LANGUAGE sql RETURN p;
GRANT EXECUTE ON FUNCTION lookup(int) TO PUBLIC;
ALTER TABLE items ALTER COLUMN "item.id" TYPE text;
SELECT consume(lookup(1));
SELECT lookup('bad'::text);
CREATE FUNCTION lookup(p items."item.id"%TYPE) RETURNS text LANGUAGE sql RETURN p;
ALTER FUNCTION lookup(items."item.id"%TYPE) SET search_path = public;
SELECT lookup(2), lookup('ok'::text);
DROP FUNCTION lookup(items."item.id"%TYPE);
SELECT lookup(3);
SELECT lookup('gone'::text);`;
export const UNRESOLVED_COLUMN_TYPES = `CREATE TABLE items (id int);
CREATE FUNCTION absent(p items.wrong%TYPE) RETURNS int LANGUAGE sql RETURN 1;
CREATE FUNCTION early() RETURNS later.id%TYPE LANGUAGE sql RETURN 2;
CREATE TABLE later (id int);
CREATE VIEW external_data AS SELECT 1 AS id;
CREATE FUNCTION uncertain(p external_data.id%TYPE) RETURNS int LANGUAGE sql RETURN 1;
SELECT uncertain(1);`;

// declaration order
export const DEPENDENCY_SQL = 'migrations/2_call.sql';
export const TARGET_SQL = 'migrations/10_define.sql';
export const TARGETS = `CREATE FUNCTION app.first() RETURNS int LANGUAGE sql RETURN 1;
CREATE FUNCTION app.second() RETURNS int LANGUAGE sql RETURN 2;
CREATE TABLE app.events(id int);`;
export const FORWARD_SQL = `CREATE SCHEMA app;
CREATE FUNCTION app.total() RETURNS int LANGUAGE sql AS $$
SELECT app.first()+app.second()+app.first()+app.first()
FROM app.events;
$$;`;
export const BODY_CASES = [
    {
        body: "DO $$ BEGIN CASE 'a' WHEN 'a','b' THEN PERFORM lost(); ELSE NULL; END CASE; END $$;",
        caller: 'Statement',
    },
    { body: "CREATE FUNCTION f() RETURNS int LANGUAGE sql AS 'SELECT lost()';", caller: 'public.f()' },
    { body: 'CREATE FUNCTION f() RETURNS int LANGUAGE sql RETURN lost();', caller: 'public.f()' },
    {
        body: 'CREATE FUNCTION f() RETURNS int LANGUAGE sql BEGIN ATOMIC SELECT 1; SELECT lost(); END;',
        caller: 'public.f()',
    },
    {
        body: 'CREATE FUNCTION f() RETURNS int LANGUAGE plpgsql AS $$ BEGIN IF random()>0 THEN RETURN lost(); END IF; RETURN 1; END $$;',
        caller: 'public.f()',
    },
    { body: "DO $$ BEGIN EXECUTE 'SELECT ' || 'lost()'; END $$;", caller: 'Statement' },
    { body: "DO $$ BEGIN EXECUTE format('SELECT %I()', 'lost'); END $$;", caller: 'Statement' },
    { body: 'CREATE FUNCTION f(p int DEFAULT lost()) RETURNS int LANGUAGE sql RETURN p;', caller: 'public.f(int4)' },
    { body: 'CREATE TABLE t(id int DEFAULT lost(), CHECK (id>0));', caller: 'public.t' },
    { body: 'CREATE TABLE t(id int, CHECK (id>lost()));', caller: 'public.t' },
    { body: 'CREATE VIEW report AS SELECT lost();', caller: 'public.report' },
    { body: 'CREATE TABLE t(id int); CREATE POLICY read ON t USING (lost());', caller: 'Statement' },
    { body: 'CREATE TABLE t(id int); SELECT id::lost FROM t;', caller: 'Statement' },
    { body: 'GRANT EXECUTE ON FUNCTION lost(int) TO signup;', caller: 'Statement' },
    { body: 'REVOKE EXECUTE ON FUNCTION lost(int) FROM public;', caller: 'Statement' },
];
export const NESTED_SQL = `DO $body$
BEGIN
    -- do not read SELECT other()
    RAISE NOTICE 'SELECT other()';
    EXECUTE 'SELECT ''🇫🇷'', missing()';
    EXECUTE $cmd$SELECT 'δ', next_missing()$cmd$;
END
$body$;`;
export const DYNAMIC_SQL = `CREATE FUNCTION pick(t text,v text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE format('SELECT 1 FROM absent WHERE id=%L',v);
    EXECUTE format('SELECT 1 FROM %I',t);
END $$;`;
export const VISIBLE_SQL = `CREATE SCHEMA "A.B";
CREATE TABLE "A.B"."Events"(id int);
CREATE FUNCTION "A.B"."Find"(p "A.B"."Events") RETURNS int LANGUAGE sql RETURN p.id;
CREATE FUNCTION public.ok(p int) RETURNS int LANGUAGE sql SET search_path="A.B"
AS $$ WITH rows AS (SELECT a.id FROM "Events" a)
SELECT p FROM rows r WHERE EXISTS (SELECT 1 FROM rows o WHERE o.id=r.id) $$;
SELECT "A.B"."Find"(e) FROM "A.B"."Events" e;
SELECT ok(1);
SELECT * FROM "Events";`;
export const REPLACED_SQL = `CREATE FUNCTION f() RETURNS int LANGUAGE sql RETURN old_dependency();
CREATE OR REPLACE FUNCTION f() RETURNS int LANGUAGE sql RETURN new_dependency();
ALTER FUNCTION f() RENAME TO kept;
SELECT f(),kept();
DROP FUNCTION kept();
SELECT kept();
CREATE FUNCTION kept() RETURNS int LANGUAGE sql RETURN 0;`;

// multibyte target
export const INTO_SQL = `CREATE FUNCTION public.read_asset() RETURNS text LANGUAGE plpgsql AS $$
DECLARE "résultat" text;
BEGIN
    SELECT '東京' INTO STRICT /* 📦 */ "résultat" FROM public.assets;
    RETURN "résultat";
END $$;`;

// operators
export const OPERATOR_SIGNATURES = `CREATE FUNCTION positive(n bigint) RETURNS boolean LANGUAGE sql RETURN n > 0;
CREATE OPERATOR public.!! (PROCEDURE = positive, RIGHTARG = integer);
CREATE OPERATOR public.@@ (LEFTARG = text, RIGHTARG = text, FUNCTION = public.same);
CREATE FUNCTION public.same(a text, b text) RETURNS boolean LANGUAGE sql RETURN a = b;`;
export const OPERATOR_SQL = `CREATE FUNCTION public."@@"(a integer, b text) RETURNS boolean LANGUAGE sql RETURN a::text = b;
CREATE OPERATOR public.@@ (FUNCTION = public."@@", RIGHTARG = text, LEFTARG = integer);
DROP OPERATOR public.@@ (integer, text);
SELECT public."@@"(1, '1'::text);`;

// registration order
export const JOBS = `SELECT cron.schedule('daily','0 0 * * *','SELECT tally()');
SELECT cron.schedule(job_name=>'hourly',schedule=>'0 * * * *',command=>'SELECT tally()');
SELECT cron.schedule_in_database('remote','* * * * *','SELECT tally()','other');
SELECT cron.schedule('* * * * *','CALL tally()');`;
export const TALLY = 'CREATE FUNCTION tally() RETURNS int LANGUAGE sql RETURN 1;';
export const JOB_LIFETIMES = `SELECT cron.schedule('once','* * * * *','SELECT tally()');
SELECT cron.schedule('once','* * * * *','SELECT tally()');
SELECT cron.unschedule('once');
SELECT cron.schedule('once','* * * * *','SELECT tally()');
SAVEPOINT before_job;
SELECT cron.schedule('later','* * * * *','SELECT missing()');
ROLLBACK TO before_job;
SELECT cron.schedule('later','* * * * *','SELECT tally()');`;
export const REQUEST_HOOK_SQL = `ALTER ROLE web SET pgrst.db_pre_request='app.valid';
CREATE SCHEMA app;
CREATE FUNCTION app.valid(n int DEFAULT 1) RETURNS int LANGUAGE sql RETURN n;
SET pgrst.db_pre_request='app.valid';
ALTER ROLE web RESET pgrst.db_pre_request;
RESET pgrst.db_pre_request;`;
export const EXTENSION_SQL = `SELECT extensions.digest('abc','sha256');
CREATE EXTENSION pgcrypto WITH SCHEMA extensions;
SELECT extensions.digest('abc','sha256'),extensions.unknown_function();
DROP EXTENSION pgcrypto;
SELECT extensions.digest('abc','sha256');`;

// transaction boundaries
export const INVALID_SAVEPOINT = 'SELECT missing_before();\nROLLBACK TO SAVEPOINT absent;';
export const SAVEPOINTS = `CREATE TABLE kept(k int);
SAVEPOINT a;
CREATE TABLE first_row(k int);
SAVEPOINT a;
CREATE TABLE second_row(k int);
ROLLBACK TO a;
SELECT * FROM second_row;
ROLLBACK TO a;
RELEASE a;
SELECT * FROM first_row;
ROLLBACK TO a;
SELECT * FROM first_row;
SELECT * FROM kept;`;
export const CHAIN = `BEGIN;
CREATE SCHEMA authz;
CREATE TABLE authz.events(k int);
SET LOCAL search_path=authz;
SELECT * FROM events;
COMMIT AND CHAIN;
SELECT * FROM events;
DROP TABLE authz.events;
SELECT * FROM authz.events;
ROLLBACK AND CHAIN;
SELECT * FROM authz.events;
COMMIT;`;
