# SQL

Read this rule when you write SQL.

## SQL style

- Fully qualify cross-schema references.
- Prefer explicit column lists for each `INSERT` and every grant of write privileges.
- Keep table constraints close to the definition unless the migration must add them later for dependency reasons.
- Write keywords, type names, and the literals `NULL`, `TRUE`, and `FALSE` in uppercase, and identifiers and function
  names in lowercase. Start each clause on its own line:

```sql
SELECT count(*)
FROM order_items
WHERE deleted_at IS NULL;
```

- Write `<>` for not equal, cast with `::` in PostgreSQL, and name the columns in `GROUP BY` and `ORDER BY` instead of
  their positions.
- In a function body, write the PL/pgSQL keywords and the built-in types in uppercase too, such as `BEGIN`, `IF`,
  `INTO`, `PERFORM`, `RETURN`, and `UUID`.
- Write `ANY (`, `ALL (`, `SOME (`, `EXISTS (`, `NOT (`, and `DISTINCT (` with one space before the bracket, and
  `ARRAY(` with none.
- Write `NEW`, `OLD`, `FOUND`, `SQLERRM`, `SQLSTATE`, and the `TG_` names in uppercase or in lowercase, not in a mix.
- For a function body written as a string, use `$$` quotes. A PostgreSQL `LANGUAGE SQL` body can also return an
  expression or group statements in an atomic block. Write these bodies without quotes.

```sql
CREATE FUNCTION app.double_count(p_count INTEGER)
RETURNS INTEGER
LANGUAGE SQL
IMMUTABLE
SECURITY INVOKER
RETURN p_count * 2;
```

```sql
CREATE FUNCTION app.record_visit(p_page_id INTEGER)
RETURNS VOID
LANGUAGE SQL
VOLATILE
SECURITY INVOKER
BEGIN ATOMIC
    INSERT INTO app.visits (page_id) VALUES (p_page_id);
    UPDATE app.pages SET last_visit = CURRENT_TIMESTAMP WHERE id = p_page_id;
END;
```

## Naming

<!-- level: all -->

### SQL case rules

- Fully qualify grants and function signatures when names have more than one possible meaning.
- Do not use quoted sentence-style identifiers for local policy names.
- Do not use pluralization or prefixes inconsistently inside one schema.

### Migration filenames

Follow the migration tool's file names. Name each migration for its durable database change.

### SQL tables and columns

- Table names identify the domain set stored by the relation.
- Column names identify the value, not the application layer that reads it.
- Foreign-key columns use the referenced concept plus `_id`.
- Timestamp columns use stable names such as `created_at`, `updated_at`, `deleted_at`, or a concrete domain event time.

### SQL functions and parameters

- SQL function names use the verbs of `NAMING.md`. These verbs apply to functions, not migration filenames.
- Parameter names never collide with table columns.
- Name a `SECURITY DEFINER` function for the privileged action it takes.
- Do not name functions like arbitrary script tasks.

### Indexes, constraints, triggers, and policies

- Name constraints and scope them to their table or concept.
- Name indexes by table plus their columns or purpose.
- Name triggers by event and action.
- Name policies by actor plus allowed action.
- Keep names stable because they appear in migrations, errors, grants, and database inspection output.
