export const COMMITTED_SQL = `select 1 = ANY($2);
-- migrate:down
select 2;
`;
export const CORRECTED_SQL = 'SELECT 1 = ANY ($2);\n';
export const PROTECTED_MIGRATIONS = [
    { cutoff: 'all', writable: ['migrations/3_example.down.sql', 'queries/example.sql'] },
    { cutoff: '2', writable: ['migrations/3_example.down.sql', 'migrations/3_example.sql', 'queries/example.sql'] },
    {
        cutoff: 'none',
        writable: [
            'migrations/2_example.sql',
            'migrations/3_example.down.sql',
            'migrations/3_example.sql',
            'queries/example.sql',
        ],
    },
] as const;
export const SQLFLUFF_PLACEHOLDERS = {
    original: `-- OPERATOR (extensions.&&)
SELECT 'OPERATOR (extensions.&&)', a OPERATOR (extensions.&&) b;
SAVEPOINT
    "café";
ROLLBACK TO SAVEPOINT "café";
RELEASE SAVEPOINT "café";
select 1;
`,
    formattedInput: `-- OPERATOR (extensions.&&)
SELECT 'OPERATOR (extensions.&&)', a OPERATOR (g0000000001.=) b;
SELECT 0000000000002;
SELECT 000000000000000000003;
SELECT 00000000000000004;
select 1;
`,
} as const;
export const UNSAFE_SQL_FIXES = [
    {
        name: 'a parameter moved to another expression',
        sql: 'CREATE FUNCTION app.pick(p_id INT) RETURNS INT LANGUAGE sql RETURN p_id - 1;\n',
        written: 'CREATE FUNCTION app.pick(p_id INT) RETURNS INT LANGUAGE sql RETURN 1 - $001;\n',
    },
    {
        name: 'a duplicated parameter',
        sql: 'CREATE FUNCTION app.pick(p_id INT) RETURNS INT LANGUAGE sql RETURN p_id;\n',
        written: 'CREATE FUNCTION app.pick(p_id INT) RETURNS INT LANGUAGE sql RETURN $001 + $001;\n',
    },
    {
        name: 'a reordered savepoint',
        sql: 'SAVEPOINT a;\nSAVEPOINT b;\n',
        written: 'SELECT 0002;\nSELECT 0001;\n',
    },
    {
        name: 'a statement moved past a protected token',
        sql: 'SAVEPOINT a;\nSELECT 2;\n',
        written: 'SELECT 2;\nSELECT 0001;\n',
    },
    { name: 'a syntax error', sql: 'SELECT 1;\n', written: 'SELECT FROM;\n' },
    {
        name: 'a lost parameter',
        sql: 'CREATE FUNCTION app.pick(p_id INT) RETURNS INT LANGUAGE sql RETURN p_id;\n',
        written: 'CREATE FUNCTION app.pick(p_id INT) RETURNS INT LANGUAGE sql RETURN 1;\n',
    },
    {
        name: 'a dropped WHERE clause',
        sql: 'DELETE FROM app.ledger WHERE id = 1;\n',
        written: 'DELETE FROM app.ledger;\n',
    },
    { name: 'a changed positional parameter', sql: 'SELECT $2;\n', written: 'SELECT $1;\n' },
    { name: 'a lost psql directive', sql: '\\set x 1\nSELECT 1;\n', written: 'SELECT 1;\n' },
    { name: 'a renamed psql string variable', sql: "SELECT :'first';\n", written: "SELECT :'last';\n" },
    { name: 'a new SQLFluff finding', sql: 'select * FROM app.orders;\n', written: 'SELECT * FROM app.orders;\n' },
] as const;
export const UNSPACED_ANY = 'select 1 = ANY($2);\n';
