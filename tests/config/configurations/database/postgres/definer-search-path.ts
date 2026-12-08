export const DEFINER_FUNCTION_SQL =
    '-- The invite form grants access to teams that the caller cannot read.\nCREATE FUNCTION grant_access() RETURNS void LANGUAGE sql SECURITY DEFINER AS $$ SELECT 1 $$;\n';
export const DEFINER_PATH_MESSAGES = [
    {
        clause: 'SET search_path = app, "$user"',
        message:
            "public.grant_access(): This SECURITY DEFINER function sets search_path = 'app', '$user', where other roles can create the objects it uses. Set search_path = '' and qualify every name inside it.",
    },
    {
        clause: 'SET search_path FROM CURRENT',
        message:
            "public.grant_access(): This SECURITY DEFINER function takes its search_path FROM CURRENT, so the session that runs the migration chooses it. Set search_path = '' and qualify every name inside it.",
    },
] as const;
export const DEFINER_REASON_CASES = [
    {
        name: 'only comments on the line directly above the CREATE',
        tables: '',
        files: {
            'migrations/1_create.sql': `/* The invite form reads every team. */ -- The caller cannot read them.
/* It runs as its owner. */ /* The owner reads
   every team. */
CREATE FUNCTION app.list_members() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT 1 $$;
`,
        },
        findings: [],
    },
    {
        name: 'code after the comment on the line above the CREATE',
        tables: '',
        files: {
            'migrations/1_create.sql': `/* The invite form reads every team. */ SELECT 1;
CREATE FUNCTION app.list_members() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT 1 $$;
`,
        },
        findings: [{ file: 'migrations/1_create.sql', line: 2, fingerprint: 'app.list_members()' }],
    },
    {
        name: 'a comment directly above the CREATE, and a later ALTER FUNCTION without one',
        tables: '',
        files: {
            'migrations/1_create.sql':
                "-- The invite form lists the members of teams that the caller cannot read.\nCREATE FUNCTION app.list_members() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT 1 $$;\n",
            'migrations/2_alter.sql': 'ALTER FUNCTION app.list_members() SECURITY DEFINER;\n',
        },
        findings: [],
    },
    {
        name: 'a blank line between the comment and the CREATE',
        tables: '',
        files: {
            'migrations/1_create.sql': `-- The invite form lists the members of teams that the caller cannot read.

CREATE FUNCTION app.list_members() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT 1 $$;
`,
        },
        findings: [{ file: 'migrations/1_create.sql', line: 3, fingerprint: 'app.list_members()' }],
    },
    {
        name: 'a comment only at the end of the CREATE line',
        tables: '',
        files: {
            'migrations/1_create.sql':
                "CREATE FUNCTION app.list_members() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT 1 $$; -- The invite form reads every team.\n",
        },
        findings: [{ file: 'migrations/1_create.sql', line: 1, fingerprint: 'app.list_members()' }],
    },
    {
        name: 'a block comment over several lines directly above the CREATE',
        tables: '',
        files: {
            'migrations/1_create.sql': `/* The invite form lists the members of teams
   that the caller cannot read. */
CREATE FUNCTION app.list_members() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT 1 $$;
`,
        },
        findings: [],
    },
    {
        name: 'an indented comment directly above an indented CREATE',
        tables: '',
        files: {
            'migrations/1_create.sql': `BEGIN;
    -- The invite form lists the members of teams that the caller cannot read.
    CREATE FUNCTION app.list_members() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT 1 $$;
COMMIT;
`,
        },
        findings: [],
    },
    {
        name: 'a comment at the end of the statement above the CREATE',
        tables: '',
        files: {
            'migrations/1_create.sql':
                "SET lock_timeout = '1s'; -- Fail fast when a table is busy.\nCREATE FUNCTION app.list_members() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT 1 $$;\n",
        },
        findings: [{ file: 'migrations/1_create.sql', line: 2, fingerprint: 'app.list_members()' }],
    },
    {
        name: 'a -- inside the dollar body on the line above the CREATE',
        tables: '',
        files: {
            'migrations/1_create.sql':
                "CREATE FUNCTION app.count_members() RETURNS int LANGUAGE sql SET search_path = '' AS $$ SELECT 1 -- one row $$;\nCREATE FUNCTION app.list_members() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT 1 $$;\n",
        },
        findings: [{ file: 'migrations/1_create.sql', line: 2, fingerprint: 'app.list_members()' }],
    },
    {
        name: 'a commented CREATE, then a CREATE OR REPLACE without a comment',
        tables: '',
        files: {
            'migrations/1_create.sql':
                "-- The invite form lists the members of teams that the caller cannot read.\nCREATE FUNCTION app.list_members() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT 1 $$;\n",
            'migrations/2_replace.sql':
                "CREATE OR REPLACE FUNCTION app.list_members() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT 2 $$;\n",
        },
        findings: [{ file: 'migrations/2_replace.sql', line: 1, fingerprint: 'app.list_members()' }],
    },
    {
        name: 'a CREATE without a comment that a later ALTER FUNCTION makes SECURITY DEFINER',
        tables: '',
        files: {
            'migrations/1_create.sql':
                "CREATE FUNCTION app.list_members() RETURNS void LANGUAGE sql SET search_path = '' AS $$ SELECT 1 $$;\n",
            'migrations/2_alter.sql': 'ALTER FUNCTION app.list_members() SECURITY DEFINER;\n',
        },
        findings: [{ file: 'migrations/1_create.sql', line: 1, fingerprint: 'app.list_members()' }],
    },
    {
        name: 'a CREATE without a comment in a frozen migration that a later ALTER FUNCTION makes SECURITY DEFINER',
        tables: '[postgres]\nfrozen_through = "1"\n',
        files: {
            'migrations/1_create.sql':
                "CREATE FUNCTION app.list_members() RETURNS void LANGUAGE sql SET search_path = '' AS $$ SELECT 1 $$;\n",
            'migrations/2_alter.sql': 'ALTER FUNCTION app.list_members() SECURITY DEFINER;\n',
        },
        findings: [],
    },
    {
        name: 'a SECURITY INVOKER function without a comment',
        tables: '',
        files: {
            'migrations/1_create.sql':
                "CREATE FUNCTION app.list_members() RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$ SELECT 1 $$;\n",
        },
        findings: [],
    },
    {
        name: 'a CREATE without a comment in a frozen migration, and another in a later one',
        tables: '[postgres]\nfrozen_through = "1"\n',
        files: {
            'migrations/1_create.sql':
                "CREATE FUNCTION app.list_members() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT 1 $$;\n",
            'migrations/2_create.sql':
                "CREATE FUNCTION app.list_teams() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT 1 $$;\n",
        },
        findings: [{ file: 'migrations/2_create.sql', line: 1, fingerprint: 'app.list_teams()' }],
    },
    {
        name: 'CRLF line ends, a comment directly above one CREATE, and a blank line above another',
        tables: '',
        files: {
            'migrations/1_create.sql': `-- The invite form lists the members of teams that the caller cannot read.
CREATE FUNCTION app.list_members() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT 1 $$;
-- The admin page lists every team.

CREATE FUNCTION app.list_teams() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT 1 $$;
`.replaceAll('\n', '\r\n'),
        },
        findings: [{ file: 'migrations/1_create.sql', line: 5, fingerprint: 'app.list_teams()' }],
    },
] as const;
export const DEFINER_REASON_MESSAGE =
    'This SECURITY DEFINER function has no comment directly above its CREATE. Write one that says why it runs with the rights of its owner.';
export const DEFINER_REPAIRS = [
    {
        name: 'replacement',
        sql: "-- The invite form grants access to teams that the caller cannot read.\nCREATE OR REPLACE FUNCTION public.grant_access() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT 1 $$;\n",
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
