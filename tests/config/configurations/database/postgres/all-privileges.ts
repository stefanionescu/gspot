import {
    ORDERS_GRANT_SQL,
    INVOKER_LABEL_SQL,
    SWEEP_PROCEDURE_SQL,
} from '#tests/config/configurations/database/postgres/grants.ts';

export const DEFAULT_GRANT_ALL_CASES = [
    {
        name: 'default privileges revoked with their options in another order',
        migrations: [
            'ALTER DEFAULT PRIVILEGES FOR ROLE owner IN SCHEMA app GRANT ALL ON TABLES TO reader;\n',
            'ALTER DEFAULT PRIVILEGES IN SCHEMA app FOR ROLE owner REVOKE ALL ON TABLES FROM reader;\n',
        ],
        findings: [],
    },
    {
        name: 'default privileges for every schema that a later migration revokes',
        migrations: [
            'ALTER DEFAULT PRIVILEGES GRANT ALL ON TABLES TO reader;\n',
            'ALTER DEFAULT PRIVILEGES REVOKE ALL ON TABLES FROM reader;\n',
        ],
        findings: [],
    },
    {
        name: 'default privileges in two schemas that a later migration revokes in one',
        migrations: [
            'ALTER DEFAULT PRIVILEGES IN SCHEMA app, billing GRANT ALL ON TABLES TO reader;\n',
            'ALTER DEFAULT PRIVILEGES IN SCHEMA app REVOKE ALL ON TABLES FROM reader;\n',
        ],
        findings: [{ file: 'migrations/1_change.sql', line: 1, rule: 'grant-all' }],
    },
    {
        name: 'default privileges in two schemas that later statements revoke one schema at a time',
        migrations: [
            'ALTER DEFAULT PRIVILEGES IN SCHEMA app, billing GRANT ALL ON TABLES TO reader;\n',
            'ALTER DEFAULT PRIVILEGES IN SCHEMA app REVOKE ALL ON TABLES FROM reader;\nALTER DEFAULT PRIVILEGES IN SCHEMA billing REVOKE ALL ON TABLES FROM reader;\n',
        ],
        findings: [],
    },
    {
        name: 'default privileges in two schemas that a later migration revokes in another order',
        migrations: [
            'ALTER DEFAULT PRIVILEGES IN SCHEMA app, billing GRANT ALL ON TABLES TO reader;\n',
            'ALTER DEFAULT PRIVILEGES IN SCHEMA billing, app REVOKE ALL ON TABLES FROM reader;\n',
        ],
        findings: [],
    },
    {
        name: 'default privileges of a named role that a revoke for the role that runs it leaves',
        migrations: [
            'ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";\n',
            'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;\n',
        ],
        findings: [{ file: 'migrations/1_change.sql', line: 1, rule: 'grant-all' }],
    },
    {
        name: 'default privileges on functions that a later revoke of EXECUTE ends',
        migrations: [
            'ALTER DEFAULT PRIVILEGES IN SCHEMA app GRANT ALL ON FUNCTIONS TO reader;\n',
            'ALTER DEFAULT PRIVILEGES IN SCHEMA app REVOKE EXECUTE ON FUNCTIONS FROM reader;\n',
        ],
        findings: [],
    },
] as const;
export const GRANT_ALL_CASES = [
    {
        name: 'a later revoke of one privilege',
        migrations: [ORDERS_GRANT_SQL, 'REVOKE TRUNCATE ON TABLE app.orders FROM reader;\n'],
        findings: [{ file: 'migrations/1_change.sql', line: 1, rule: 'grant-all' }],
    },
    {
        name: 'a later revoke of the grant option',
        migrations: [
            'GRANT ALL ON TABLE app.orders TO reader WITH GRANT OPTION;\n',
            'REVOKE GRANT OPTION FOR ALL ON TABLE app.orders FROM reader;\n',
        ],
        findings: [{ file: 'migrations/1_change.sql', line: 1, rule: 'grant-all' }],
    },
    {
        name: 'a second grant of all to the same role',
        migrations: [ORDERS_GRANT_SQL, ORDERS_GRANT_SQL],
        findings: [{ file: 'migrations/2_change.sql', line: 1, rule: 'grant-all' }],
    },
    {
        name: 'two migrations with the same text around a revoke',
        migrations: [ORDERS_GRANT_SQL, 'REVOKE ALL ON TABLE app.orders FROM reader;\n', ORDERS_GRANT_SQL],
        findings: [{ file: 'migrations/3_change.sql', line: 1, rule: 'grant-all' }],
    },
    {
        name: 'a later revoke in CRLF migrations',
        migrations: ['GRANT ALL ON TABLE app.orders TO reader;\r\n', 'REVOKE ALL ON TABLE app.orders FROM reader;\r\n'],
        findings: [],
    },
    {
        name: 'a later revoke on every table of the schema',
        migrations: [ORDERS_GRANT_SQL, 'REVOKE ALL ON ALL TABLES IN SCHEMA app FROM reader;\n'],
        findings: [],
    },
    {
        name: 'a sequence grant that a revoke on every table of the schema leaves',
        migrations: [
            'GRANT ALL ON SEQUENCE app.order_ids TO reader;\n',
            'REVOKE ALL ON ALL TABLES IN SCHEMA app FROM reader;\n',
        ],
        findings: [{ file: 'migrations/1_change.sql', line: 1, rule: 'grant-all' }],
    },
    {
        name: 'a later revoke on a type',
        migrations: ['GRANT ALL ON TYPE app.mood TO reader;\n', 'REVOKE ALL ON TYPE app.mood FROM reader;\n'],
        findings: [],
    },
    {
        name: 'a schema grant that still holds for one of its roles',
        migrations: ['GRANT ALL ON SCHEMA app TO reader, writer;\n', 'REVOKE ALL ON SCHEMA app FROM reader;\n'],
        findings: [{ file: 'migrations/1_change.sql', line: 1, rule: 'grant-all' }],
    },
    {
        name: 'a grant of all on a function',
        migrations: [INVOKER_LABEL_SQL, 'GRANT ALL ON FUNCTION app.label(int) TO reader;\n'],
        findings: [{ file: 'migrations/2_change.sql', line: 1, rule: 'grant-all' }],
    },
    {
        name: 'a grant of all on a function that no migration creates',
        migrations: ['GRANT ALL ON FUNCTION ext.fn(int) TO reader;\n'],
        findings: [{ file: 'migrations/1_change.sql', line: 1, rule: 'grant-all' }],
    },
    {
        name: 'a grant of all on a function to PUBLIC',
        migrations: [
            `${INVOKER_LABEL_SQL}REVOKE EXECUTE ON FUNCTION app.label(int) FROM PUBLIC;\n`,
            'GRANT ALL ON FUNCTION app.label(int) TO PUBLIC;\n',
        ],
        findings: [{ file: 'migrations/2_change.sql', line: 1, rule: 'grant-all' }],
    },
    {
        name: 'a grant of all on a function that spells its argument types another way',
        migrations: [
            "CREATE FUNCTION app.stamp(p timestamptz, q integer) RETURNS int LANGUAGE sql STABLE SET search_path = '' AS $$ SELECT 1 $$;\n",
            'GRANT ALL ON FUNCTION app.stamp(timestamp with time zone, int4) TO reader;\n',
        ],
        findings: [{ file: 'migrations/2_change.sql', line: 1, rule: 'grant-all' }],
    },
    {
        name: 'a grant of all and then of EXECUTE on one function',
        migrations: [
            INVOKER_LABEL_SQL,
            'GRANT ALL ON FUNCTION app.label(int) TO reader;\nGRANT EXECUTE ON FUNCTION app.label(int) TO reader;\n',
        ],
        findings: [{ file: 'migrations/2_change.sql', line: 1, rule: 'grant-all' }],
    },
    {
        name: 'grants of all on functions that a later migration revokes or drops',
        migrations: [
            `GRANT ALL ON FUNCTION app.label(int) TO reader;
GRANT ALL ON FUNCTION billing.total(int) TO reader;
GRANT ALL ON FUNCTION app.rank(int) TO reader;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA app TO reader;
`,
            `REVOKE ALL ON FUNCTION app.label(int) FROM reader;
DROP FUNCTION billing.total(int);
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA app FROM reader;
`,
        ],
        findings: [],
    },
    {
        name: 'a later revoke with CASCADE',
        migrations: [ORDERS_GRANT_SQL, 'REVOKE ALL ON TABLE app.orders FROM reader CASCADE;\n'],
        findings: [],
    },
    {
        name: 'a later revoke that leaves out the schema and the quotes',
        migrations: ['GRANT ALL ON TABLE "public"."Orders" TO "anon";\n', 'REVOKE ALL ON "Orders" FROM anon;\n'],
        findings: [],
    },
    {
        name: 'a grant on every table of the schema that a revoke on one table leaves',
        migrations: [
            'GRANT ALL ON ALL TABLES IN SCHEMA app TO reader;\n',
            'REVOKE ALL ON TABLE app.orders FROM reader;\n',
        ],
        findings: [{ file: 'migrations/1_change.sql', line: 1, rule: 'grant-all' }],
    },
    {
        name: 'a grant on a sequence named as a table that a revoke on every sequence of the schema ends',
        migrations: [
            'CREATE SEQUENCE app.order_ids;\nGRANT ALL ON TABLE app.order_ids TO reader;\n',
            'REVOKE ALL ON ALL SEQUENCES IN SCHEMA app FROM reader;\n',
        ],
        findings: [],
    },
    {
        name: 'a grant on a sequence named as a table that a revoke on every table of the schema leaves',
        migrations: [
            'CREATE SEQUENCE app.order_ids;\nGRANT ALL ON TABLE app.order_ids TO reader;\n',
            'REVOKE ALL ON ALL TABLES IN SCHEMA app FROM reader;\n',
        ],
        findings: [{ file: 'migrations/1_change.sql', line: 2, rule: 'grant-all' }],
    },
    {
        name: 'a later revoke on a database',
        migrations: ['GRANT ALL ON DATABASE postgres TO reader;\n', 'REVOKE ALL ON DATABASE postgres FROM reader;\n'],
        findings: [],
    },
    {
        name: 'a later revoke of EXECUTE, the one privilege of a function',
        migrations: [
            `${INVOKER_LABEL_SQL}GRANT ALL ON FUNCTION app.label(int) TO reader;\n`,
            'REVOKE EXECUTE ON FUNCTION app.label(int) FROM reader;\n',
        ],
        findings: [],
    },
    {
        name: 'a later revoke on every routine of the schema',
        migrations: [
            `${INVOKER_LABEL_SQL}GRANT ALL ON FUNCTION app.label(int) TO reader;\n`,
            'REVOKE ALL ON ALL ROUTINES IN SCHEMA app FROM reader;\n',
        ],
        findings: [],
    },
    {
        name: 'a procedure grant that a revoke on every procedure of the schema ends',
        migrations: [
            `${SWEEP_PROCEDURE_SQL}GRANT ALL ON PROCEDURE app.sweep() TO reader;\n`,
            'REVOKE ALL ON ALL PROCEDURES IN SCHEMA app FROM reader;\n',
        ],
        findings: [],
    },
    {
        name: 'a procedure grant that a revoke on every function of the schema leaves',
        migrations: [
            `${SWEEP_PROCEDURE_SQL}GRANT ALL ON PROCEDURE app.sweep() TO reader;\n`,
            'REVOKE ALL ON ALL FUNCTIONS IN SCHEMA app FROM reader;\n',
        ],
        findings: [{ file: 'migrations/1_change.sql', line: 2, rule: 'grant-all' }],
    },
    {
        name: 'a later revoke that spells the argument types another way',
        migrations: [
            "CREATE FUNCTION app.stamp(p character varying) RETURNS int LANGUAGE sql STABLE SET search_path = '' AS $$ SELECT 1 $$;\nGRANT ALL ON FUNCTION app.stamp(character varying) TO reader;\n",
            'REVOKE ALL ON FUNCTION app.stamp(varchar) FROM reader;\n',
        ],
        findings: [],
    },
    {
        name: 'a pg_dump grant on a function that a later revoke ends',
        migrations: [
            'GRANT ALL ON FUNCTION "public"."rank"("p_id" "uuid", "p_n" integer) TO "anon";\n',
            'REVOKE ALL ON FUNCTION public.rank(uuid, int) FROM anon;\n',
        ],
        findings: [],
    },
] as const;
