import { BANNER_LINE } from '#tests/config/configurations/database/postgres/migration-samples.ts';

const GRANTS_BANNER = `${BANNER_LINE}
-- Grants
${BANNER_LINE}

`;
const PRICED_TABLE_SQL = `${BANNER_LINE}
-- Tables
${BANNER_LINE}

CREATE TABLE app.items (id uuid, name text, price int);

`;
export const GRANT_ORDER_CASES = [
    {
        name: 'a function revoke below a function grant',
        migrations: [
            `${GRANTS_BANNER}GRANT EXECUTE ON FUNCTION app.one() TO reader;

REVOKE ALL ON FUNCTION app.two() FROM public;
`,
        ],
        findings: [{ rule: 'grant-order', text: 'app.two' }],
    },
    {
        name: 'a table grant below a function revoke',
        migrations: [
            `${GRANTS_BANNER}REVOKE ALL ON FUNCTION app.one() FROM public;

GRANT SELECT ON TABLE app.items TO reader;
`,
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
            `${GRANTS_BANNER}GRANT UPDATE (name) ON TABLE app.items TO editor;
GRANT SELECT ON TABLE app.items TO editor;
`,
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
            `${GRANTS_BANNER}REVOKE ALL ON FUNCTION app.longer_name() FROM public;
REVOKE ALL ON FUNCTION app.a() FROM public;
`,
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
            `${PRICED_TABLE_SQL}${GRANTS_BANNER}GRANT USAGE ON SCHEMA app TO reader;

GRANT SELECT (id, name) ON TABLE app.items TO reader;
GRANT SELECT, UPDATE (name, price) ON TABLE app.items TO editor;

REVOKE ALL ON FUNCTION app.a() FROM public;
REVOKE ALL ON FUNCTION app.bb() FROM public;

GRANT EXECUTE ON FUNCTION app.a() TO reader;
`,
        ],
    },
    {
        name: 'a comment that splits a run',
        migrations: [
            `${GRANTS_BANNER}REVOKE ALL ON FUNCTION app.longer_name() FROM public;
-- The readers call this one.
REVOKE ALL ON FUNCTION app.a() FROM public;
`,
        ],
    },
    {
        name: 'a revoke on several lines measured as one line',
        migrations: [
            `${GRANTS_BANNER}REVOKE ALL ON FUNCTION app.a() FROM public;
REVOKE ALL ON FUNCTION app.bb(
    integer
) FROM public;
`,
        ],
    },
] as const;
