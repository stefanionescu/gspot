# Check PostgreSQL dependencies in execution order

**Gspot CLI 0.5.0** includes the three dependency checks, their settings, and the tests in section 14.
The [PostgreSQL guide](docs/src/content/docs/docs/postgres.mdx) covers migration and test order.
The [Supabase guide](docs/src/content/docs/docs/supabase.mdx) covers Auth hooks.
The [CLI manifest](packages/cli/package.json) sets the version.
Release, publication, and backend adoption are separate decisions.
The naming changes preserve the behavior of ESLint rules, SQLFluff settings, and command flags.

Find the first use of an object that does not exist yet. A reset can pass when a stored query first runs
once the last migration finishes. Check the statement that introduces the dependency, including inside a file.

## Scope and evidence

The source is **Gspot handoff** in the backend document `IMPROVEMENTS-4.md`. See also **Migration order and
ownership**, **Cycles and late work**, **Dependencies in the test suites**, and **Evidence and rehearsal**.

The backend audit reports 27 forward dependencies in 142 migrations. It counts a caller and target once.
It also reports 49 calls to later test helpers among 760 distinct pairs. These figures describe the source
before the proposed rebuild to 143 files. They are examples for regression tests, never expected totals in Gspot.

| Source example                                                    | Expected result                                                                |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `0000 public.parse_cursor` calls `0002 errors.refuse` three times | One pair with the first use and the later definition                           |
| `0003` Storage checks                                             | Sixteen missing owner tables and two configuration tables                      |
| `0027 listings.validate_calendar_quantity`                        | One read of `0029 listings.calendar_terms`                                     |
| `0029 listings.get_companion_price`                               | Both `get_sellable_variants` and `get_sale_price` from `0031` in one query     |
| `0036` schedules five jobs                                        | Five named callers, including two calls to `public.send_edge_function_request` |
| SQL harness                                                       | Forty calls to a later file and nine to a later definition in the same file    |
| Helpers in mutually dependent files                               | No cycle unless routine calls themselves close a path                          |

Keep [migration versions](packages/cli/src/configurations/database/postgres/checks/migration-order.ts),
[applied history](packages/cli/src/configurations/database/postgres/checks/edited-migrations.ts),
and `structure/function-order` separate. Their exceptions grant no permission to use a later object.

## Reading the plan

The numbered sections below match `DEP-01` through `DEP-14` in the local `plan` folder.
Open `index.html` there for the change order, callable signatures, state transitions, diagrams, and acceptance cases.
The [source index](NOMENCLATURE.md#source-index) lists the files, types, functions, and parameters in this revision.

Sections 1 to 3 define the inputs. Sections 4 to 6 describe the replay, lookup, and SQL parser.
Sections 7 to 11 cover jobs, hooks, triggers, cycles, and test runs.
Sections 12 to 14 describe the output, source files, [test audit](#test-audit-before-implementation), and verification commands.

## 1. Define the checks and settings

Use level `all` and stage `commit` for all three checks. Keep them read only. Install no tool and offer no fixer.

| Check                             | Run     | Input and time of resolution                                      |
| --------------------------------- | ------- | ----------------------------------------------------------------- |
| `postgres/migration-dependencies` | `scope` | Each reference against the state before its statement             |
| `supabase/hook-dependencies`      | `scope` | Enabled database hooks against the finished application schema    |
| `postgres/test-dependencies`      | `once`  | Each declared run against a private copy of its application state |

Extend the [PostgreSQL settings schema](packages/cli/src/schemas/settings/configurations.ts).
Use the existing [path schemas](packages/cli/src/schemas/settings/fields.ts) and derive the types from the schema.

- `postgres.jobs_last` is a Boolean. Leave it off unless the project requires its registrations in the final migration.
  Target resolution applies regardless of placement policy.
- `postgres.test_runs` is an optional list of strict records. Each has a unique `name` within its owner,
  an ordered `setup` list of literal paths, and optional `files` globs for isolated cases.
  Require at least one input. Reject unknown fields, duplicate names, and escaping paths.
- Use the scope that writes the record as its migration owner. Resolve paths relative to that scope once.
  A child can declare its own runs. Never run an inherited declaration twice.

Keep setup order, including repeated paths. Treat an omitted `files` list as a setup-only run.
Allow `setup = []` when at least one case pattern exists. A supplied `test_runs` list must be nonempty.

Proposed settings for the backend follow. The first run loads the ordinary helpers. The second verifies the
additional setup for committed runs. Keep this example out of the backend settings until adoption.

```toml
[postgres]
jobs_last = true
test_runs = [
    { name = "ordinary", setup = ["supabase/tests/suites/sql/harness/index.pgsql"], files = ["supabase/tests/suites/sql/**/*.test.sql"] },
    { name = "committed", setup = ["supabase/tests/suites/sql/harness/index.pgsql", "supabase/tests/suites/sql/harness/state.pgsql"] },
]
```

## 2. Select the snapshot and owner

Reuse [staged selection](packages/cli/src/commands/check/staged.ts) and the [file planner](packages/cli/src/engine/plan/files.ts).
When tracked bytes match the index, read the existing tree. If they differ, use the index copy.
Never repair a staged error with working tree bytes. Read includes and configuration from that same snapshot.

1. Match scope migrations with `migrations = true`. Respect `postgres.migrations_folder`, default patterns,
   and nested application boundaries. Add the scoped Supabase project file to the hook selector.
   Exclude that file from the migration read.
2. Select the test check once with `when = { setting = "postgres.test_runs" }`.
   Use [written scopes](packages/cli/src/settings/scopes.ts) to enumerate owners. The backend declares a child scope for
   `supabase/tests/suites`. Only explicit setup, case, and include paths can cross into that child.
3. Leave `files` off the once record. A setup or include can have any extension.
   Use the repository run to see deletions, renames, and child paths.
4. Use `findWrittenSetting` to identify owners, then `getTable` for their resolved values.
   [Path inheritance](packages/cli/src/settings/values/inherit.ts) already joins nested paths to the scope.
   Select each owner's migrations separately. Never pass the broad test selection to `readMigrations`.
5. Preserve [selection and skip rules](packages/cli/src/engine/plan/skips.ts).
   Absent test settings produce a setting skip. A project with no declared inputs needs no synthetic error.
6. Keep unchanged callers in staged findings. Preserve the [explicit path filter](packages/cli/src/engine/results.ts)
   for a user who names files. Keep seed, teardown, rollback, and application SQL separate.
7. Share the [unmatched path reader](packages/cli/src/configurations/general/gspot/checks/unmatched-paths.ts).
   Match by the full setting key and list index. Let an active `gspot/unmatched-paths` report a missing selector it covers.
   The test reader reports it when run alone.
8. Validate inputs before skipping a blocked setup. Use `invalid-input` for a folder in place of a file,
   an excluded prerequisite, or an unmatched case pattern. Preserve the engine's error for a failed read.
   Report a missing include at the command.

## 3. Validate the input order

Use [the migration reader](packages/cli/src/configurations/database/postgres/checks/migrations.ts) for every owner.
Read all versions, including frozen migrations. Omit `.down.sql` files and the regions after a real down marker.
Use `listVersionNumbers` and `compareMigrationVersions` for numeric order. Preserve the existing base comparison.

Move `listVersionFindings` into the shared reader. Reuse the existing version and syntax rule IDs.
A missing or duplicate version blocks dependency analysis. A filename tie never resolves it.
Preserve the existing history check and the behavior of unrelated consumers.

Choose one reporter per owner from the active plan. For syntax errors prefer `postgres/migration-order`,
then the first eligible scope reader, then the test check.
For version errors consider only migration order and the new dependency readers.

Report each shared error once. Skip dependent checks with the cause and continue independent owners.
Return the test check's actual file list and findings. When another check reports a blocked owner,
name the owner and reporter in a run note. If another check blocks every owner, use the existing skipped status.

## 4. Replay the schema at each use

The [current replay](packages/cli/src/configurations/database/postgres/checks/schema/build.ts) builds a final schema.
[Transaction handling](packages/cli/src/configurations/database/postgres/checks/schema/state.ts) discards rolled back statements before that replay.
A dependency check must visit those statements too.

1. Parse once per ordered input. Record every declaration site by owner, version, statement ordinal, and original span.
   Include definitions later removed. Use this index only for diagnostics.
2. Share the statement handlers. Before applying a statement, resolve its uses against the live objects.
   Handle references within the new object explicitly. An earlier signature stays distinct from a new overload.
3. Keep stable object identities across rename and schema move. An explicit replacement updates the body and keeps
   applicable rights. A drop and recreation starts a new lifetime. A duplicate definition is a separate error.
4. Track changes to names, fields, roles, settings, grants, bindings, and pending effects in transaction order.
   Honor `postgres.assume_in_transaction`. Support rollback, savepoints, release, and chained transactions.
   Keep findings even if rollback undoes the changes.
5. Block the replay with `invalid-input` for an unknown savepoint or inconsistent transaction boundary.
   Account for implicit transactions around a migration. Report the error once per owner. Prefer the migration
   dependency check, then the test dependency check for that owner's runs, then the hook dependency check.
6. Keep the final schema for existing consumers. Cache by scope, revision, ordered paths, and source bytes.
   Keep test overlays private. Invalidate affected inputs after a fix. Avoid a full schema copy per statement.

Keep the SQL readers below the check entry points. Put the job and request setting readers with the shared references.
The ordered replay can then use both without importing the check that starts it.
Keep nested parsing asynchronous and apply each resulting statement in order.

## 5. Resolve each reference

Separate [object names](packages/cli/src/configurations/database/postgres/checks/schema/names.ts) from
[routine identities](packages/cli/src/configurations/database/postgres/checks/schema/routines.ts).
The [dependency lookup](packages/cli/src/configurations/database/postgres/checks/dependencies/lookup.ts)
binds grants and changes to the declared signature. Calls can omit arguments with defaults.

- Keep schema, quoted components, object kind, and input types separate. Preserve dots inside quoted names.
  Apply the effective search path, including routine settings, local changes, and restoration. Distinguish an unknown path from a known empty path.
- Resolve aliases, local variables, common table expressions, row types, columns, and casts in their lexical scope.
  A table followed by a column list in an insert is a write.
- Bind positional and named inputs, defaults, input and output parameters, explicit casts, and variadic arguments.
  Exclude output columns. Distinguish `CALL` from a function expression. Prefer a unique exact match.
  Use [PostgreSQL resolution](https://www.postgresql.org/docs/17/typeconv-func.html) for supported conversions.
- Match `ROUTINE` to a function or procedure. Keep operators separate from functions with the same name.
  Resolve a [custom operator](https://www.postgresql.org/docs/17/sql-createoperator.html) against its function
  with the exact operand types in left to right order, including prefix operators.
- Bind `table.column%TYPE` to the column type at declaration. A later column change leaves that signature intact.
  Resolve grants, alterations, and drops at their own statements. Report missing columns and request evidence for unknown layouts.
- Record known built ins, installed extension objects, and platform objects separately. A project object with a matching name
  does not automatically shadow every overload. Never allow a whole schema by prefix.
- Report an incompatible signature only when all candidates fail. If runtime types, visibility, or external definitions
  prevent a decision, retain the unresolved expression for review. A later object cannot displace a valid earlier match.
- Preserve the difference between lookup time and invocation time. A later declaration can help explain a call cycle
  when both bodies become live together. It cannot clear the original late use.

## 6. Read executable SQL

The [SQL reader](packages/cli/src/parsers/code/sql/references.ts) and [its tests](tests/suites/unit/cli/parsers/code/sql/references.test.ts) share the query traversal.
Keep `listSqlReferences` as the SQLFluff entry point. Point [the SQLFluff input](packages/cli/src/configurations/language/sql/sqlfluff-input.ts) and the moved test
at the new module. Keep the same classification for aliases and parameters.

Group SQL code in [one folder](packages/cli/src/parsers/code/sql/). Use `tokens.ts` for scanning,
`statements.ts` for the parse tree, `bodies.ts` for function bodies, and `plpgsql.ts` for procedural statements.
In `queries.ts`, `listLintQueries` preserves the file positions a linter needs. `listPlpgsqlQueries` also returns
the branches and loops that control each expression. `values.ts` follows quoted SQL back to its source.
Keep tests under [the same names](tests/suites/unit/cli/parsers/code/sql/).

Extend the [SQL parser](packages/cli/src/parsers/code/sql/statements.ts), [procedural reader](packages/cli/src/parsers/code/sql/plpgsql.ts),
and [query positions](packages/cli/src/parsers/code/sql/queries.ts) only where the dependency reader needs missing positions.
Preserve SQLFluff input and formatting behavior.

- Inspect types, casts, defaults, constraints, views, policies, grants, revokes, inserts, updates, deletes,
  trigger definitions, and procedural statements. Inspect every definition at its original location, including replaced routines.
- Cover dollar quoted bodies, `RETURN`, `BEGIN ATOMIC`, and `DO` blocks. Reuse [standard body extraction](packages/cli/src/parsers/code/sql/bodies.ts).
  Preserve the enclosing statement and the position of every nested use.
- Follow SQL only in executable arguments. Support constant concatenation, fixed `format` strings, bound trigger arguments,
  and values passed through a resolved helper to `EXECUTE`. Track known identifiers separately from unknown data values.
- Compose source ranges through quoting, escape sequences, replacement text, multibyte characters, and both line endings.
  An expression with no source position needs evidence.
- Preserve the column after an `INTO` target in both SQLFluff and dependency checks.
  PostgreSQL replaces each byte with a space. Convert the padding to the width of the source text.
- A comment or ordinary message creates no edge.
  The diagnostic strings in sources `0054` and `0061` must never form a cycle.

## 7. Check jobs and request hooks

Read [pg_cron](https://github.com/citusdata/pg_cron) registrations at the scheduling statement.
Recognize `cron.schedule` and `cron.schedule_in_database` with their positional and named parameters.
Extract the job name, database, and command. Parse each constant command and verify its actual function or procedure and arguments.

Track named registrations separately, including two jobs that call one function. Account for removal before reuse.
Distinguish a repeated active name from a missing target. A command in another database needs evidence about that database.

Treat the active-name rule as a project convention. Track unnamed jobs by registration site.
Never execute a job. With `jobs_last` enabled, appending a migration after the jobs file must flag the unchanged registrations.

Resolve [the PostgREST setting](https://docs.postgrest.org/en/stable/references/configuration.html#db-pre-request)
at the `ALTER ROLE` or `SET` statement. The backend assigns `accounts.validate_request` in source `0006`.
Require an earlier callable function with no inputs. Handle reset separately from assignment.

## 8. Check database hooks in Supabase

Extend [the Supabase schema](packages/cli/src/schemas/configurations.ts) and
[project reader](packages/cli/src/configurations/platform/supabase/checks/project-file.ts).
Read the enabled flag and `uri` under each Auth hook. Locate the configured value through
[the TOML syntax tree](packages/cli/src/parsers/formats/toml/syntax.ts). Preserve existing Storage and Edge Function behavior.

- An absent optional project file or hook section registers nothing. A malformed file keeps its parse error.
  Ignore disabled hooks and HTTP targets.
- Extract the database, schema, and function from the target.
  Check malformed values at their key. Never print a secret, credentials, or an entire configuration line.
- Check the finished schema. For `pg-functions://postgres/accounts/set_token_role` require the custom access token
  function `accounts.set_token_role(jsonb)` returning `jsonb`. A procedure or wrong return type fails.
- Verify [schema access and execution rights](https://supabase.com/docs/guides/auth/auth-hooks) for `supabase_auth_admin`.
  Apply grants and revokes in order. A privilege with an unresolved role path needs evidence.
  Keep the existing broad grant check independent.
- Track a creator's default for a named role separately from public execution. Verify that an unrelated role cannot make the hook callable.
- Cover a change to the project file alone, a renamed target, a revoked grant, a rolled back revoke,
  a missing schema grant, a malformed address, and a disabled hook.

## 9. Bind triggers to rows

Create one binding per relation, event, and trigger. Resolve the table and function when the trigger attaches.
Expand fixed arguments separately for each binding. Do not require a relation supplied by a future binding at
the generic function declaration.

1. Track the event, timing, row or statement level, target columns, predicate, arguments, and transition aliases.
   Expose `NEW`, `OLD`, and transition rows only on reachable paths where the event supplies them.
2. Check each parent key, configuration field, media field, and literal JSON key against the bound row shape.
   Test `branch_id` on one relation and `id` on another. Distinguish unknown JSON data from a known missing key.
3. Follow [trigger event rules](https://www.postgresql.org/docs/17/sql-createtrigger.html).
   An `UPDATE OF` trigger matches columns named in the assignment. A predicate can separately prove that the value stayed equal.
   Check a renamed transition table and both sides of an event guard.
4. After a column rename, follow the new name in `UPDATE OF` and `WHEN`.
   Check names in the stored body and template arguments against the row when the trigger fires.
   A replacement uses the current row. A rollback restores both the row and the previous routine.

## 10. Trace recursion and write cycles

Keep three sets of edges. Store the source location, object lifetime, and condition on each edge.
Compare edges that can coexist. Preserve the use before definition finding even when no cycle exists.

| Graph               | Decision                                                                                                                                   |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Routine calls       | Fail a cycle between distinct routines. For a self call require separate evidence of a decreasing bound and a stopping case.               |
| Writes and triggers | Follow events, assigned columns, guards, and reachable writes. Fail a proven repeating refresh. Show the condition on an uncertain return. |
| Foreign key actions | Follow cascades and changes to referencing rows. Separate a restrictive check from a write. A self reference alone proves no loop.         |

Record an edge from a fixed call as soon as it binds. Keep a failed call as a separate observation.
For a later target, recheck only pending references to that name when a matching declaration appears.
Keep an edge only for the interval where both definitions coexist and the call can bind.

Find strongly connected components first. For each confirmed cycle show the shortest concrete return path,
breaking ties by source order. Search each component in breadth first order. Prefer a proven path to a shorter
conditional one. Require a focused termination test for direct recursion even when the source suggests a stopping case.

Link a cascade to the triggers its write can fire. Evaluate immediate effects,
`SET CONSTRAINTS`, and deferred checks at commit. Follow writes from deferred triggers through any further
triggers they fire. Discard pending effects on rollback.

Test the listing refresh separately from an `UPDATE OF` trigger. Source `0029` uses an `AFTER UPDATE` statement trigger.
A price write can fire it again. Compare both transition tables by listing ID. Unchanged quantity bounds leave no
IDs for the updater. Prove that stop, then change the sample to repeat the write.

For the recursive price search test an advancing offer, fewer remaining copies, and the final offer.

## 11. Read each SQL test run

Start every run from the finished application schema of its owner. Use a fresh overlay for setup.
Read the setup files in order as one unit, matching the backend's `psql --single-transaction` invocation.
Respect explicit transaction boundaries. Then start each matching case from that completed setup.
Keep case effects out of other cases, runs, and application checks.

The static input ends with the declared SQL files. The backend separately rehearses its preparation command,
the first test calls, and recovery after an interruption.

1. Recognize [relative `\ir` includes](https://www.postgresql.org/docs/17/app-psql.html) before the parser masks client commands.
   Expand at the command position relative to the containing file. Preserve the source stack, including the line of each include.
2. Follow only tracked regular files inside the declared owner. Reject missing or escaping paths and active include cycles.
   Expand a repeated include after it returns. Report a duplicate definition at its second declaration.
3. Expand overlapping case patterns once per path in stable order. Report each unmatched pattern at its setting.
4. Check the ordinary `index.pgsql` alone before adding `state.pgsql` for committed setup.
   Verify the 415 ordinary helpers and seven additional helpers in the backend rehearsal. Treat `test_data.start_state` as a table.
5. Follow the change and the read array passed to `test_data.run_undone_change` in `payment_approval.test.sql`.
   Resolve the temporary rename of `public.send_edge_function_request(text,jsonb)`, the wrapper, and its nested call to the renamed function.
6. Restore the prior object and privileges on the [caught exception](https://www.postgresql.org/docs/17/plpgsql-control-structures.html#PLPGSQL-ERROR-TRAPPING).
   Keep findings from inside the block. Test the separate replacement in `telegram.test.sql` and the next clean case.
   Infer executable parameters from the helper body. Never special case backend names.

## 12. Report what the check can prove

Use existing [findings](packages/cli/src/types/engine.ts), [filtering](packages/cli/src/engine/results.ts),
and [report exits](packages/cli/src/engine/run/report.ts). Keep the public JSON shape.

| Verdict        | Rule or output                                                             | Action                                                                               |
| -------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Resolved       | No finding                                                                 | Accept a unique visible match or a proven external object.                           |
| Broken         | `missing-object`, `late-object`, `wrong-signature`, `duplicate-definition` | Point to the use and the defining, changing, or dropping statement when known.       |
| Broken         | `job-target`, `job-order`, `duplicate-job`, `hook-target`, `hook-access`   | Identify the registration, expected target, and missing right or declaration.        |
| Broken         | `invalid-input`                                                            | Point to an absent prerequisite, invalid run input, or transaction boundary.         |
| Broken         | `invalid-field`, `invalid-include`, `include-cycle`, `dependency-cycle`    | Identify the binding, include chain, or shortest executable path.                    |
| Needs evidence | `needs-evidence`                                                           | Name the unresolved expression or condition and the focused test that can settle it. |

The `needs-evidence` rule reports a finding at level `all`. It requests evidence without claiming a proven defect.
An unaddressed finding returns 1. A clean completed run returns 0. Preserve existing errors, cancellation,
and skipped states. Never turn uncertainty into an automatic exception.

Keep the original path, line, column, caller, expected kind and signature, and later declaration in text and JSON.
Apply explicit path filters first, then ignores. Normalize the remaining paths before adding rerun commands.

Group repeated uses by check, scope, run, case, caller lifetime and binding, target, and rule.
Keep distinct functions, jobs, and bindings separate.
Sort by source order. Report all independent missing references. Avoid cascading errors from one absent prerequisite.

## 13. Connect the checks and document them

The checks use the existing commands, dependencies, and workflows. The source files below own each step.

| Folder                                                                                   | Target files                                                                    | Responsibility                                                                          |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| [SQL parsers](packages/cli/src/parsers/code/sql/)                                        | `references.ts`, `values.ts`                                                    | Walk nested queries and map executable strings to their source spans                    |
| [Final schema](packages/cli/src/configurations/database/postgres/checks/schema/)         | `build.ts`, `names.ts`, `roles.ts`                                              | Build the final schema and share name and role rules with dependency checks             |
| [Ordered checks](packages/cli/src/configurations/database/postgres/checks/dependencies/) | `migrations.ts`, `replay.ts`, `transactions.ts`, `test-runs.ts`                 | Read ordered migrations, restore state at transaction boundaries, and isolate test runs |
| Same folder                                                                              | `declarations.ts`, `lookup.ts`, `calls.ts`, `privileges.ts`, `registrations.ts` | Track names, signatures, access rights, jobs, and request settings                      |
| Same folder                                                                              | `statements.ts`, `bodies.ts`, `conditions.ts`                                   | Follow references and executable arguments in reachable statements                      |
| Same folder                                                                              | `tables.ts`, `triggers.ts`, `fields.ts`, `writes.ts`, `cycles.ts`               | Check row fields, writes, foreign key actions, and cycle paths                          |
| [Supabase checks](packages/cli/src/configurations/platform/supabase/checks/)             | `hook-dependencies.ts`                                                          | Check Auth targets, signatures, and privileges                                          |
| [PostgreSQL values](packages/cli/src/config/configurations/postgres/)                    | `dependencies.ts`, `builtins.ts`                                                | Keep rule names, explanations, and supported external signatures together               |

Extend [parser types](packages/cli/src/types/parsers/), [PostgreSQL types](packages/cli/src/types/configurations/postgres/),
and [Supabase values](packages/cli/src/config/configurations/supabase.ts) in place.
Derive setting and project file types from their schemas. Keep the PostgreSQL layer independent of Supabase configuration parsing.

1. Add the three records to the [PostgreSQL manifest](packages/cli/src/configurations/database/postgres/manifest.toml)
   and [Supabase manifest](packages/cli/src/configurations/platform/supabase/manifest.toml).
   Include a small failure, its repair, and the limit of static analysis in each explanation.
2. Join the scope checks inside `guardMigrationChecks` in the [registry](packages/cli/src/configurations/check-registry.ts).
   Register the repository test check separately. Give each declared owner the same validated migration input and error ownership.
3. Verify [the CLI reference](packages/cli/src/reference.ts), settings schema, `list`, and `explain`.
   Keep [SQL formatting](docs/src/content/docs/docs/sql.mdx), [PostgreSQL](docs/src/content/docs/docs/postgres.mdx),
   [Supabase](docs/src/content/docs/docs/supabase.mdx), and the [integration examples](docs/src/config/integration/pages.ts)
   in sync. Use the same guide groups in the overview, sidebar, site menus, and agent index.
   Keep generated references driven by manifests and schemas.
4. Read the check count from the generated reference. Keep generated pages out of the source tree.
5. Explain how to fix a late call in a new migration without moving applied history. Show a same file failure,
   a hook grant, an ordered test run, and one runtime case that needs evidence.

Static analysis never connects to a database, runs repository SQL, dispatches jobs, or reorders files.

### Backend ownership

- The backend pin of Gspot 0.4.9 predates [standard body measurement](packages/cli/src/configurations/database/postgres/checks/functions/bodies.ts).
  Retain those tests. Recount the 102 `RETURN` and 20 atomic bodies on adoption.
- The backend owns the return from 20 to 15 inputs after the three oversized signatures retire.
  It also owns both `get_review_counts` exceptions, stale paths, allowed names, caller reasons, Squawk exceptions,
  email styles, and import boundaries.
- Leave prelaunch permissions, backend migrations, test helpers, and deployment alone. The backend must rehearse
  first calls, grants, role changes, jobs, recursion bounds, deferred constraints, and rollback on a disposable database.
  An object left in a dirty database cannot make the source check pass.

## 14. Verify the changes

### Test audit before implementation

The audit covers all 912 tracked files under [tests](tests/). The 716 test files map to 6,366 recorded cases.
The remaining files supply fixtures, setup, types, schemas, and tool inputs.

The `tests/` tree is identical at `0614febb75` and `a916d4fa41`.
The earlier run executed 6,356 cases and skipped ten. It included 372 passing integration cases
and five passing end-to-end cases. A fresh unit run at `a916d4fa41` passed 5,979 cases, skipped seven, and failed none.
These results describe the baseline before the dependency checks and test repairs.

The review compared inputs and assertions, traced shared helpers, and tested specific faults in a disposable checkout.
The counts below refer only to the selected tests. The local plan has the evidence under **Test audit**
and the new cases under **Acceptance cases**.

| Test                                                                                                                                                                                                            | What passed                                                                                                              | Required change                                                                                                                                                                                    |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Vitest selection](tests/suites/unit/cli/engine/plan/files/selection.test.ts)                                                                                                                                   | Even the unchanged fake produced an error. The file count still matched.                                                 | Give the version probe a valid response. Keep the full push selection. Require a root pass, the nested input and one test command through the fake.                                                |
| [Jest selection](tests/suites/unit/cli/configurations/testing/jest.test.ts)                                                                                                                                     | The test passed after an error before launch. A missing argument became an empty regular expression.                     | Require a passed row and one nonempty pattern. Match the child test and reject the copy directory.                                                                                                 |
| [Staged copy](tests/suites/unit/cli/commands/check/staged/narrowed.test.ts)                                                                                                                                     | All four tests passed when the writer skipped.                                                                           | Record the command in a test-owned folder outside the project. Assert it ran once in the copy and left the working tree untouched.                                                                 |
| [SQLFluff](tests/suites/unit/cli/configurations/language/sql/checks.test.ts)                                                                                                                                    | Both single-run tests accepted zero launches. All 37 cases accepted column one for every body diagnostic.                | Assert command counts and arguments. Keep the file and column in `runFakeSqlfluff`. Distinguish the retained INTO finding from the one that should disappear.                                      |
| [Function size](tests/suites/unit/cli/configurations/database/postgres/checks/functions/size.test.ts) and [triviality](tests/suites/unit/cli/configurations/database/postgres/checks/functions/trivial.test.ts) | All 12 accepted wrong counts and a statement limit labeled as a line limit in separate runs.                             | In `STANDARD_BODIES` require the exact rules, locations and counts. Check zero, one, two and three statements and both three-line findings.                                                        |
| [Migration paths](tests/suites/unit/cli/configurations/database/postgres/checks/migrations.test.ts)                                                                                                             | Both folder cases accepted a lost `app/` prefix.                                                                         | Require full relative paths and distinct content for same-named files in the root and child. Check default and custom folders and the separate Squawk selection.                                   |
| [Editor schema](tests/suites/unit/cli/settings/reference.test.ts)                                                                                                                                               | All 19 tests accepted removal of the root PostgreSQL property.                                                           | Assert both settings by name at the root and in a scope. Validate real documents through the runtime, published schema and [Taplo](tests/suites/integration/configurations/language/toml.test.ts). |
| [Default privileges](tests/suites/unit/cli/configurations/database/postgres/checks/access/grants.test.ts)                                                                                                       | All 81 grants and schema tests accepted treating a named role's default as public.                                       | Extend [the creator example](tests/config/configurations/database/postgres/routines.ts) with a default grant by Bob to a named reader. Only Alice's public routine should report.                  |
| [Xcode](tests/suites/unit/cli/configurations/infrastructure/xcode.test.ts)                                                                                                                                      | All 18 tests accepted an error in the clean root beside a nested finding.                                                | Match check, scope and status before comparing paths in mixed reports.                                                                                                                             |
| [Command failures](tests/suites/unit/cli/engine/run/tool-runs/failures.test.ts)                                                                                                                                 | All five tests accepted missing stderr beside long stdout.                                                               | Assert both messages exist before comparing their positions.                                                                                                                                       |
| [Boolean parameters](tests/suites/unit/eslint-plugin/rules/functions/no-boolean-parameters.test.ts)                                                                                                             | All 24 tests accepted two findings on the first parameter.                                                               | Assert distinct source positions for both parameters and both class members.                                                                                                                       |
| [Rules requiring types](tests/suites/unit/eslint-plugin/plugin.test.ts)                                                                                                                                         | All 1,909 plugin cases passed after removing every type-checking flag. The no-program test silently selected zero rules. | Require `gspot/no-in-misuse` in the selected rules before checking for no reports. Keep its [typed rejection](tests/suites/unit/eslint-plugin/rules/collections/no-in-misuse.test.ts).             |

### Clean up existing tests

Do the PostgreSQL, SQLFluff, settings and staged repairs before changing the corresponding code.
Keep unrelated test cleanup separate from changes to the CLI.

1. Require the clean rows alongside failing ones in naming, shared prefixes, empty folders,
   scope ignores, unmatched paths, and weakening reasons. Check intentional skips by cause.
2. Select only `docs/missing-paths` for the [package warning](tests/suites/unit/cli/engine/run/report.test.ts).
   Require its clean row and the warning. Assert the missing tools and attempted install beside the single lookup
   in the [install test](tests/suites/unit/cli/commands/install/tools.test.ts).
3. Pair the [generator cache write](tests/suites/unit/cli/configurations/generator-outputs/generators.test.ts)
   with the same write outside the ignored folder. Prove the generator ran.
4. Keep both files in the [JavaScript cycle](tests/suites/integration/configurations/language/javascript/eslint.test.ts)
   when removing the back edge. Keep the two unaffected files in the override case.
5. Give all three [TypeScript import cases](tests/config/integration/typescript.ts) a valid replacement at the same path.
   [Each sample](tests/setup/cli/samples.ts) starts again from the baseline. Files added only to the failing input disappear.
6. Require named passing rows after repair in the [quickstarts](tests/suites/e2e/quickstart.test.ts),
   [pre-push](tests/suites/e2e/pre-push.test.ts), and [fingerprint](tests/suites/integration/configurations/general/secrets/gitleaks/fingerprints.test.ts)
   cases. Verify the pushed revision. In the [installed CLI test](tests/suites/e2e/cli.test.ts),
   require the Prettier finding on `source.js` and repair both it and `broken.sh`.
7. Remove four identical valid cases from [max-request-size](tests/suites/unit/eslint-plugin/rules/servers/max-request-size.test.ts).
   Keep one copy of each valid CommonJS input and every distinct rejection. Preserve different settings and file contexts.
   None of the 564 ordinary test tables repeated an input.
8. Separate uncovered files from denied imports in the [Python rules](tests/suites/unit/cli/configurations/general/structure/import-rules/python.test.ts).
   Move the paired workflow text in [workflow shape](tests/suites/unit/cli/configurations/infrastructure/github-actions.test.ts)
   to its existing test data. Keep the ordering assertion and the repair.
9. Trim the long tests for lint explanations, scan reports, missing paths, dependency copies, and settings values.
   Split by scenario only where the file still exceeds 300 lines. Keep stateful sequences together.
10. Use [the site audit](docs/scripts/interactions.ts) to check headings and links. Test keyboard and pointer navigation.
    Require PostgreSQL under Databases and Supabase under Platforms.
    Run a documented failure and repair in [the examples audit](docs/scripts/examples.ts).

### Tests for the dependency checks

Mirror the new parser and check files in [unit tests](tests/suites/unit/cli/).
Exercise registered checks with `runSandboxCheck`. Use `runSandboxChecks` for multiple results, notes,
errors, cancellation, and intentional skips. Match full rows before collecting findings.

- Extend the [schema examples](tests/config/settings/validation/schema.ts) and the settings, reference,
  selection, [unmatched paths](tests/suites/unit/cli/configurations/general/gspot/unmatched-paths.test.ts),
  and explanation tests. Require both setting names independently of what the generator emits.
- Test ordered setup with a repeated literal path, case-only runs, and inherited records.
  Reject a missing field, a wrong type, and a duplicate name within one owner. Permit the same name in different owners.
- Separate the scoped readers from the once check for a syntax failure, a changed migration,
  and a deleted migration under `app/[ui]`. Keep the Squawk deletion behavior.
- Require the setting skip when no run exists. In [the skip tests](tests/suites/unit/cli/engine/plan/skips.test.ts),
  write a run only in a child. Require one active repository row. Removing the child lookup must break this test.
- Change the hook project file alone. Require the hook check to run.
  Check the original syntax or version error once in a combined run and in each applicable isolated run.
- Put small schemas in [PostgreSQL test data](tests/config/configurations/database/postgres/) and
  [Supabase test data](tests/config/configurations/platform/supabase.ts). Use a valid caller and a broken one in the same sample.
- Include partial parses, quoted names, CRLF, multibyte prefixes, ambiguous defaults, unknown paths,
  an extension installed too late, and two calls on one line.
- Cover savepoint release and rollback, altered overloads, revoked rights, and an appended migration.
  Test a recursive stop, repeated refresh, missing include, repeated setup, nested quoting, isolated replacements,
  and a later definition in the same file.
- Delete the last target while the job, hook, or test caller remains.
  Assert one earliest use per caller and target. Distinguish unresolved evidence from a proven error.
- Test the shared cache with different bytes of the same length at an unchanged path.
  Cancel a replay, then rerun it. Swap two owners and reverse completion order.
  Prove no partial result survives and existing consumers receive the correct final schema.

Extend the [PostgreSQL](tests/suites/integration/configurations/database/postgres.test.ts)
and [Supabase](tests/suites/integration/configurations/platform/supabase.test.ts) integrations.
These launch [the Bun source entry](tests/setup/cli/commands.ts). Require each ID alone to fail
with its exact finding and pass after one repair. Compare exit status, JSON, and text locations.

In a separate case in [the installed CLI suite](tests/suites/e2e/cli.test.ts), use
[createGspotProject](tests/setup/sandboxes/projects/gspot.ts) and its offline Node runner.
Use one root with Supabase, migrations, a database hook, and a written test run.
Invoke all three IDs together. Require exactly one row per ID, the correct scope, and independent findings.
Repair the three inputs and require three passes.

### Staged and working files

Extend [staged selection](tests/suites/unit/cli/commands/check/staged/narrowed.test.ts).
Use two independent Git roots to repeat the following comparisons with the installed candidate.
Select `postgres/migration-dependencies` with `check --staged --only postgres/migration-dependencies --json`.
Repeat for `postgres/test-dependencies` and `supabase/hook-dependencies` with their respective inputs.

1. Stage a move that breaks an unchanged caller. Leave the repair unstaged. Require exit 1 and both locations.
2. Stage the repair and leave a break unstaged. Require exit 0 and a passing check row.
3. Repeat with deletion, a child include, a hook file change and an untracked replacement at the deleted path.
   Compare index entries, file modes and working bytes before and after each call.
4. Keep the [refusal](tests/suites/unit/cli/commands/check/refusals.test.ts) for `--staged --fix` at exit 2.
   Separately run `check --fix --only postgres/migration-dependencies --json` in the working tree.
   Repeat for each other ID. A broken input must still fail. Require zero fixes and unchanged files.

### Local results for 0.5.0

On macOS, 6,149 unit tests, 378 integration tests, and ten end-to-end tests passed.
Seven unit tests skipped cases that require another operating system or a case-sensitive filesystem.
The site audit covers 192 pages at 390, 768, 1,024, and 1,440 pixels. Agent setup is part of the Quickstart.

In a copy of the backend, the check found all 27 migration pairs in the audit.
The ordinary and committed runs each found all 49 forward calls in the test suite.
These counts cover the audited pairs. The checks report additional trigger bindings and flag references
they cannot prove from source. Four deliberate breaks in a separate copy each produced a finding at the use.
The comparison ran no SQL and changed no backend files.

### Verification commands

From the Gspot root, run the focused suites first.

```sh
mise run test unit ./tests/suites/unit/cli/parsers/code ./tests/suites/unit/cli/settings
mise run test unit ./tests/suites/unit/cli/configurations/general/gspot/unmatched-paths.test.ts
mise run test unit ./tests/suites/unit/cli/configurations/database/postgres
mise run test unit ./tests/suites/unit/cli/configurations/platform/supabase
mise run test unit ./tests/suites/unit/cli/configurations/language/sql
mise run test unit ./tests/suites/unit/cli/commands/check/staged ./tests/suites/unit/cli/commands/explain
mise run test unit ./tests/suites/unit/cli/configurations/testing/jest.test.ts ./tests/suites/unit/cli/engine/plan/files/selection.test.ts
mise run test unit ./tests/suites/unit/eslint-plugin/rules/servers/max-request-size.test.ts
mise run test unit ./tests/suites/unit/eslint-plugin/rules/functions/no-boolean-parameters.test.ts
mise run test integration ./tests/suites/integration/configurations/database/postgres.test.ts
mise run test integration ./tests/suites/integration/configurations/platform/supabase.test.ts
mise run test integration ./tests/suites/integration/configurations/language/toml.test.ts
mise run test e2e ./tests/suites/e2e/cli.test.ts
```

Run the full suites and page audit. Stage only the intended files before the final two checks.
Use the repository pin for lint and the packed candidate for the new behavior.

```sh
mise run test unit
mise run test integration
mise run test e2e
mise run docs:audit
mise exec -- gspot check
mise exec -- gspot check --staged --only commit
```

Each test command lists its selected cases and prints `0 fail`. The audit prints `0 failures`.
For the complete runs, match each skip to its platform condition and reconcile the changed tests with the audit.
Both lint runs print `Passed` and exit 0. Require the existing [tests](.github/workflows/tests.yml)
and [lint](.github/workflows/gspot.yml) jobs on the implementation commit. Leave tagging and publication for separate approval.
