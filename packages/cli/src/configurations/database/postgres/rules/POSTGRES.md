# PostgreSQL

Read this rule when you change PostgreSQL migrations, policies, functions, grants, or database tests.

Use the roles and schemas the application declares.

## Migrations

- Keep durable rows in migrations, not in seed files.
- Create each migration file with the command the project uses, such as `supabase migration new`, then write its SQL.
- Repair migration history only when the user asks.
- Make every durable change through a migration. Never use a web console or SQL editor on a remote database.
- Leave a committed migration as it is: do not edit, rename, or delete it; write each change as a new migration. A down
  section may change, because a rollback runs it as it stands.
- Start every migration with `SET lock_timeout = '1s';` and `SET statement_timeout = '60s';`, or the limits that the
  project uses.
- Reads and writes of a table wait behind a migration that waits to lock it. Keep the lock wait below the shortest
  time the application gives a request, and run a stopped migration again.
- Run each migration in one transaction. With `postgres.assume_in_transaction = false`, wrap the migration in
  `BEGIN;` and `COMMIT;`.
- Use `IF NOT EXISTS` only on a statement that cannot run in a transaction, such as `CREATE INDEX CONCURRENTLY`. Do not
  hide schema drift with `IF NOT EXISTS` anywhere else, or with `OR REPLACE` on a function that no earlier migration
  creates.
- To index a table that an earlier migration created:
    - With `postgres.assume_in_transaction = false`, write `CREATE INDEX CONCURRENTLY IF NOT EXISTS` alone in its
      own migration, after the timeouts and without `BEGIN`. It blocks no reads or writes, so set `lock_timeout = 0`
      in it and let the statement limit end it. Before a failed build runs again, drop the invalid index that it left.
    - With `postgres.assume_in_transaction = true`, a plain `CREATE INDEX` blocks writes while it builds. Ask the user to accept that, then run
      `gspot ignore postgres/squawk --rule require-concurrent-index-creation --paths '<migration>' --reason "<why>"`.

## Tables

- Use UUIDv7 keys when rows need time order.
- Use `TIMESTAMPTZ` for timestamps. Mutable rows that need audit columns get `created_at` and `updated_at`, which the
  declared timestamp trigger or the writing code updates.
- Index common filters, ordering columns, and frequent row security predicates.
- Durable invariants live in the database as generated columns, uniqueness, and check constraints, not only in client
  validation.

## Row-level security

- `UPDATE` needs both a `SELECT` and an `UPDATE` policy.

| Operation   | Policy expression                                                               |
| ----------- | ------------------------------------------------------------------------------- |
| Read rows   | `USING` selects visible existing rows                                           |
| Insert rows | `WITH CHECK` validates the proposed row; an insert policy has no `USING` clause |
| Update rows | `USING` selects existing rows and `WITH CHECK` validates their new values       |
| Delete rows | `USING` selects rows the role may delete                                        |

- Permissive policies broaden access and restrictive ones add conditions; review how all policies for the role combine.
- Check resource ownership and tenant membership. Check proposed values too, so an update cannot move a row into another
  user's or tenant's scope.
- Handle an unauthenticated identity explicitly, and limit anonymous access to the rows and operations the public API
  exposes.
- Authorize from trusted claims and current membership data, never from user-editable template metadata. Account for
  stale claims after a membership change.
- Grants and row-level security (RLS) control access separately: restrict table and schema privileges, then limit rows
  with policies. RLS does not cover `TRUNCATE`.
- Use `USING (true)` or `WITH CHECK (true)` only for a public or service-only table. Explain each open clause
  in its own comment.
- A privileged service role still needs explicit table grants, never a bypass for precise ones.
- A view that clients can read sets `security_invoker = true` on PostgreSQL 15 and later to apply the RLS of its tables.
  Otherwise, revoke access to it or keep it in a private schema.

## Functions and grants

- Declare functions `SECURITY INVOKER`, the default. Use `SECURITY DEFINER` only for a function that must cross
  row-level security or role boundaries. Give it `SET search_path = ''`, qualify every name in it, and say why in the
  comment directly above the function.
- Start every object from least privilege: `REVOKE ALL ON <object> FROM PUBLIC` and from broad roles.
- Grant execute with the full function signature, only to the roles that need it. A trigger function gets no direct
  execute grant.
- Grant schema usage only to roles that resolve objects in it, `SELECT` only for a real read path, and write access by
  column list.
- Avoid dynamic SQL. When the operation requires it, build it with `format()` and `%I` for names and `%L` for values, or
  pass values with `EXECUTE ... USING`, and constrain the input domain.
- Raise exceptions with a meaningful SQLSTATE class when clients or tests branch on it.

## Function definitions

<!-- level: all -->

- Keep a function within {setting:limits.sql.max_function_lines} code lines, {setting:limits.sql.max_function_statements}
  statements, {setting:limits.sql.max_block_nesting} levels of nesting, and
  {setting:limits.sql.max_function_parameters} parameters. Split a larger one into helper functions or a view.
- Inline functions of {setting:limits.sql.trivial_function_statements} statements or fewer into their callers,
  except trigger and event trigger functions.
- Return an expression directly. Read every variable and parameter you declare. If a PL/pgSQL function must accept
  an input it never reads, prefix its usual name with one underscore, as in `_p_order_id`.
- Declare a variable that holds one literal `CONSTANT`.
- Follow `SQL.md` for body syntax. The [SQL guide](https://generativespotting.com/docs/sql/#functions) explains how
  gspot counts lines and statements.
- A `WHEN OTHERS` handler re-raises the error, or puts `SQLERRM` and `SQLSTATE` in what it logs.
- Give every function `SET search_path = ''` and a volatility: `IMMUTABLE`, `STABLE`, or `VOLATILE`. Name no schema in a
  search_path but `pg_catalog` and `pg_temp`, and qualify every other name.
- A procedure takes no volatility, and a procedure that commits or rolls back takes no `SET` clause.
- A SQL function that the planner inlines takes no `SET` clause of any setting; qualify every name in it instead.
- A function with a SQL-standard body, `BEGIN ATOMIC ... END` or `RETURN`, needs no `SET search_path`, because
  PostgreSQL resolves its names when it creates the function.
- Revoke `EXECUTE` from `PUBLIC` on every function, then grant it to the roles that call it.

## Migration layout

<!-- level: all -->

Keep the sections of a migration in this order, and leave out the ones it does not need:

1. Extensions, Schema, Roles, then Types.
2. Check functions, then Tables.
3. Internal functions, Trigger functions, then RPC functions.
4. Views, Indexes, then Triggers.
5. Row Level Security, Comments, then Grants.
6. Rows, Buckets, Cron, Realtime, then Data API.

Put each statement under the banner of its section. Only `SET` statements come before the first banner. A banner is
three comment lines:

```sql
-- ============================================================================
-- Tables
-- ============================================================================
```

- Split a long section into topics with titles such as `Internal functions: Text`, and keep the topics of a section
  next to each other.
- Create each table with its columns and constraints. A migration never alters a table that it creates, except to turn
  on row level security.
- Put a function above Tables, under Check functions, only when a table of the migration calls it in a check, a
  default, or a generated column.
- A trigger function goes under Trigger functions, a function that clients call under RPC functions, and any other
  function under Internal functions.
- In Row Level Security, enable row level security on every table first, then write the policies. The policies of
  each role keep the order in which the migration creates the tables.
- Order the Grants section as schema grants, table grants, function revokes, then function grants. Grant the
  privileges of a table in the order `SELECT`, `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `REFERENCES`, `TRIGGER`, and
  list granted columns in the order of the table.
- Sort each run of `REVOKE` lines, `GRANT EXECUTE` lines, or the `ALTER TABLE` lines of row level security by length,
  shortest first. `ENABLE`, `DISABLE`, `FORCE`, and `NO FORCE` lines each form their own runs. A blank line or a comment
  ends a run.
- Put each clause of a trigger on its own line, flush left: the name, the timing and events with `ON` and the table,
  then `FROM`, the deferral, `REFERENCING`, `FOR EACH ROW`, `WHEN`, and `EXECUTE FUNCTION`.
- Put each clause of a policy on its own line, flush left: `CREATE POLICY` with `ON` and the table, then `AS`, `FOR`
  and `TO` on one line, `USING`, and `WITH CHECK`.
- Put each clause of a function on its own line after the parameters, flush left. Order the clauses `RETURNS`,
  `LANGUAGE`, `TRANSFORM`, `WINDOW`, volatility, `LEAKPROOF`, `STRICT`, `SECURITY`, `PARALLEL`, `COST`, `ROWS`,
  `SUPPORT`, then each `SET` or `RESET` as written, and the body last. Always write `SECURITY`.
- Grant or revoke on one object per statement. Write a grant on one line when it fits the print width. Otherwise,
  start each privilege on its own line, flush left, with `ON` and the roles on the last line.
- Put a comment about a trigger, a policy, a grant, or the header of a function above the statement, not inside it. A
  comment on a parameter or a `RETURNS TABLE` column stays in its list.
- List the columns of a table first, with `created_at` and `updated_at` last among them, then the constraints in order:
  `PRIMARY KEY`, `UNIQUE`, `EXCLUDE`, `FOREIGN KEY`, `CHECK`. Keep keys, references, and checks out of column
  definitions, and start `REFERENCES` on its own line at the indent of its constraint.
- Write `ON UPDATE` and `ON DELETE` on each foreign key, also when the action is `NO ACTION`.
- Write a `CHECK` on one line when it fits the print width. Otherwise, end the line with `CHECK (`, put each condition
  on its own line one step deeper with `AND` or `OR` first, and close with `)` at the indent of the opening line.
- Start the `VALUES` of an `INSERT` on their own line. Keep one row beside `VALUES`, or put several rows one per line,
  flush left. Break a row past the print width one value per line, one step deeper.
- Wrap comments at the comment width, and write no bare `--` line inside a comment block. Outside function bodies,
  put a blank line before a comment that follows a line of code, unless the comment stands inside a statement, as
  between the columns of a table.
- Put one space between `--` and the text of a comment.
- Write a list of columns, parameters, argument types, or `json_build_object` and `jsonb_build_object` pairs on one
  line when that line fits the print width. Otherwise, put each item on its own line, and keep each key beside its
  value.
- Name a policy `<role>_can_<action>_<subject>`, such as `shopper_can_read_orders`. The action is `read`, `insert`,
  `update`, `delete`, or `manage` for `FOR ALL`, and `user` stands for the `authenticated` role.
- Name a constraint `<table>_<subject>_<suffix>`, with `key` for `UNIQUE`, `excl` for `EXCLUDE`, `fkey` for
  `FOREIGN KEY`, or `check` for `CHECK`, and a primary key `<table>_pkey`. Name an index `<table>_<subject>_index`, or
  `<table>_<subject>_key` when it is unique.

## Tests

- pgTAP tests cover schema, constraints, grants, triggers, RLS, functions, and other behavior a migration owns.
- Integration tests run against a local database and exercise client flows, auth, and RLS. They never mock grants or
  policies away, because they verify the database behavior.
- A schema change that another project consumes regenerates the types and updates the dependent tests.
- Name pgTAP files for the table or function under test.
