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
