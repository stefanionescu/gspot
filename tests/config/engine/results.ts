// The second migration creates app.purge again, which keeps its fingerprint.
export const PURGE_FUNCTIONS = {
    files: {
        'migrations/1_purge.sql': `CREATE FUNCTION app.purge(p_table text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE 'DELETE FROM ' || p_table;
END $$;
CREATE FUNCTION app.empty(p_table text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE 'TRUNCATE ' || p_table;
END $$;
`,
        'migrations/2_purge.sql': `CREATE OR REPLACE FUNCTION app.purge(p_table text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE 'DELETE FROM app.' || p_table;
END $$;
`,
    },
    fingerprints: ['app.empty(text)', 'app.purge(text)'],
} as const;
export const PURGE_IGNORE = `[[ignore]]
check = "postgres/dynamic-sql"
rule = "app.purge(text)"
reason = "The purge job passes a table name from a fixed list."
`;
export const STALE_IGNORE_FINDING = {
    file: 'gspot.toml',
    line: 7,
    rule: 'stale-ignore',
    message:
        "The ignore of postgres/dynamic-sql for app.dropped(text) hides no finding. Remove it with gspot unignore postgres/dynamic-sql --rule 'app.dropped(text)'.",
} as const;
// The second ignore names a function that no migration defines.
export const STALE_IGNORES = `${PURGE_IGNORE}
[[ignore]]
check = "postgres/dynamic-sql"
rule = "app.dropped(text)"
reason = "The cleanup job passes a table name from a fixed list."
`;
