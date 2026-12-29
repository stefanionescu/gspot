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
