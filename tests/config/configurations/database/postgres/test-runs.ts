// helper calls
export const APP_SEND = 'CREATE FUNCTION public.send(label text,details jsonb) RETURNS text LANGUAGE sql RETURN label;';
export const CHANGE_ROUTINE = `CREATE FUNCTION run_change(p_change text,p_reads text[]) RETURNS void LANGUAGE plpgsql AS $body$
DECLARE cmd text;
BEGIN
    BEGIN
        IF p_change IS NOT NULL THEN EXECUTE p_change; END IF;
        FOREACH cmd IN ARRAY p_reads LOOP
            EXECUTE cmd;
        END LOOP;
        RAISE EXCEPTION 'undo';
    EXCEPTION WHEN raise_exception THEN
        IF SQLERRM <> 'undo' THEN RAISE; END IF;
    END;
END
$body$;`;
export const RETURNED_SQL = `CREATE FUNCTION select_command(p_name text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
    RETURN format('SELECT %I()',p_name);
END $$;
CREATE FUNCTION wrap_command(p_name text) RETURNS text LANGUAGE sql AS $$
    SELECT format('SELECT (%s)',select_command(p_name))
$$;
CREATE PROCEDURE run_command(p_sql text) LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE p_sql;
END $$;`;
export const COMMAND_CALLS = `SELECT wrap_command('unused');
CALL run_command(wrap_command('called'));`;
export const STATEMENT_ROWS = `SELECT run_change(t.change, ARRAY[t.query])
FROM (VALUES
    ('CREATE TEMP TABLE red (id int)', 'SELECT * FROM red'),
    ('CREATE TEMP TABLE blue (id int)', 'SELECT * FROM blue')
) AS t(change,query);`;
export const PARTIAL_READS = `SELECT run_change(NULL, ARRAY[
    'SELECT before_unknown()',
    current_setting('test.next_query'),
    'SELECT after_unknown()'
]);`;
export const FORWARDED_SQL = `CREATE FUNCTION forward_query(p_sql text) RETURNS void LANGUAGE sql AS $$
SELECT run_change(NULL,ARRAY[format('SELECT future_call(%L)',p_sql)]) $$;
CREATE FUNCTION future_call(p text) RETURNS text LANGUAGE sql RETURN p;`;
export const GUARDED_COMMAND = String.raw`CREATE PROCEDURE run_sql(p_sql text) LANGUAGE plpgsql AS $body$
BEGIN
    IF p_sql ~* '^\s*(SELECT|WITH)\M' OR p_sql ~* '\mRETURNING\M' THEN
        EXECUTE format('WITH t AS (%s) SELECT count(*) FROM t', p_sql);
    ELSE
        EXECUTE p_sql;
    END IF;
END $body$;`;
export const TEMPORARY_SQL = `SELECT run_change(
    $change$
    ALTER FUNCTION public.send(text,jsonb) RENAME TO saved;
    CREATE FUNCTION public.send(label text,details jsonb)
    RETURNS text LANGUAGE sql AS $wrapper$
        SELECT public.saved(label,details);
    $wrapper$;
    $change$,
    ARRAY[
        'SELECT public.send(''one'',''{}''::jsonb)',
        'SELECT public.send(''two'',''{}''::jsonb)',
        'SELECT public.send(''three'',''{}''::jsonb)',
        'SELECT public.send(''four'',''{}''::jsonb)',
        'SELECT public.saved(''five'',''{}''::jsonb)'
    ]
);
SELECT public.send('after','{}'::jsonb);`;
export const ORDINARY_RUN =
    '[postgres]\ntest_runs=[{name="ordinary",setup=["harness/index.pgsql"],files=["cases/**/*.sql"]}]';
export const SETUP_ONLY = '[postgres]\ntest_runs=[{name="ordinary",setup=["harness/index.pgsql"]}]';
export const SETUP_PATH = 'harness/index.pgsql';
export const CASE_PATH = 'cases/first.test.sql';

// temporary tables
export const CASE_REPLACEMENT = `CREATE TEMP TABLE posts(id int);
CREATE OR REPLACE FUNCTION deliver() RETURNS void LANGUAGE sql AS $$
    INSERT INTO pg_temp.posts VALUES (1);
$$;`;
export const TEMPORARY_TABLES = `CREATE FUNCTION read_results() RETURNS int LANGUAGE sql SET search_path = ''
AS $$ SELECT count(*) FROM pg_temp.results $$;
CREATE PROCEDURE prepare_results() LANGUAGE plpgsql AS $$
BEGIN
    CREATE TEMPORARY TABLE results (id int);
    CREATE TEMPORARY VIEW current_results AS SELECT * FROM pg_temp.results;
END $$;
CREATE FUNCTION prepare_case() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    CALL prepare_results();
END $$;`;
export const READY_CASE = `SELECT prepare_case();
SELECT read_results();
SELECT * FROM current_results;
SELECT * FROM pg_temp.results;`;

// includes
export const INCLUDE_SQL = String.raw`-- \ir nope.sql
SELECT '\ir ignored.sql';
\ir sub/step.txt
SELECT staged_value();
\ir 'last step.pgsql'`;
export const INCLUDE_FILES = {
    [SETUP_PATH]: INCLUDE_SQL,
    'harness/sub/step.txt': '\\ir ../helpers.pgsql\n',
    'harness/helpers.pgsql': 'CREATE FUNCTION staged_value() RETURNS int LANGUAGE sql RETURN 2;',
    'harness/last step.pgsql': 'SELECT staged_value();',
};
export const REPEATED_SETUP = `[postgres]
test_runs = [
    {name='once',setup=['a.pgsql']},
    {name='twice',setup=['a.pgsql','a.pgsql']},
    {name='separate',setup=[],files=['cases/*.sql','cases/**/*.test.sql']},
    {name='again',setup=[],files=['cases/*.sql']}
]`;
export const ORDERED_SETUP = `[postgres]
test_runs = [
    {name="ordinary", setup=["setup.pgsql","finish.pgsql"]},
    {name="committed", setup=["finish.pgsql","setup.pgsql","state.pgsql"]}
]`;
export const ORDERED_FILES = {
    'setup.pgsql': `CREATE FUNCTION setup_helper() RETURNS int LANGUAGE sql RETURN final_helper();
CREATE FUNCTION early() RETURNS int LANGUAGE sql RETURN later();
CREATE FUNCTION later() RETURNS int LANGUAGE sql RETURN 1;`,
    'finish.pgsql': 'CREATE FUNCTION final_helper() RETURNS int LANGUAGE sql RETURN 3;',
    'state.pgsql': 'CREATE TABLE start_state(id int); INSERT INTO start_state(id) VALUES (setup_helper());',
};
export const INVALID_RUNS = `[postgres]
test_runs = [
    { name='missing',setup=['absent.sql'] },
    { name='folder',setup=['harness'] },
    { name='none',setup=[],files=['missing/*.sql','missing/*.sql'] }
]`;
export const CHILD_RUNS = `[[scope]]
path='app'
configurations=['postgres']
[scope.postgres]
test_runs=[{name='verify',setup=['setup.sql']}]`;
export const OWNER_RUNS = `[postgres]
test_runs=[{name='verify',setup=['setup.sql']}]
[[scope]]
path='app'
configurations=['postgres']
[scope.postgres]
migrations_folder='[ui]'
test_runs=[{name='verify',setup=['suites/setup.sql'],files=['suites/*.case.sql']}]
[[scope]]
path='app/suites'
configurations=['postgres']`;
