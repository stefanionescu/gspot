export const DYNAMIC_SQL_CASES = [
    { name: 'text joined with ||', reported: true, statement: "EXECUTE 'DELETE FROM ' || p_table;" },
    {
        name: 'a value put into format() with %s',
        reported: true,
        statement: "EXECUTE format('DELETE FROM %s', p_table);",
    },
    {
        name: 'a query of RETURN QUERY EXECUTE joined with ||',
        reported: true,
        statement: "RETURN QUERY EXECUTE 'SELECT 1 FROM ' || p_table;",
    },
    {
        name: 'a name quoted by format() with %I',
        reported: false,
        statement: "EXECUTE format('DELETE FROM %I', p_table);",
    },
    {
        name: 'a value passed with USING',
        reported: false,
        statement: "EXECUTE 'DELETE FROM app.items WHERE owner = $1' USING p_table;",
    },
    { name: 'a constant statement', reported: false, statement: "EXECUTE 'TRUNCATE app.items';" },
] as const;
export const DYNAMIC_SQL_FINDING = {
    fingerprint: 'app.purge(text)',
    message:
        'app.purge(text): This EXECUTE builds SQL from joined text. Use format() with %I for names and %L for values, or pass values with EXECUTE ... USING.',
} as const;
