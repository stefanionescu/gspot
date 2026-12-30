---
title: Exceptions
description: "An exception lets a particular finding pass. It records why the project accepts that finding."
---

For one line, use a suppression comment. To limit an exception by file, path, or rule, use `gspot ignore`.
It saves the exception in `gspot.toml`.

A saved exception can hide future findings. Use the smallest scope that fits and explain it in at least two words.
Use `gspot explain ./<file>` to see which checks and exceptions apply to a file.

## Suppress one line

Use the tool's own comment on the line it applies to. For example, a CLI can print its result.

```javascript
// eslint-disable-next-line no-console -- reason: the command prints its result
console.log(result);
```

Delete the comment to restore the rule. `gspot/suppressions` checks for a reason and rejects comments
that bypass size or complexity limits. [Change the limit](/docs/gspot-toml/#changes-that-need-a-reason)
if it needs to change for the project.

## Ignore one finding

Some checks report a fingerprint that identifies an object. Copy it from `gspot check --json` into `--rule`.
For example, the first command covers the `avatars` bucket. The second restores the check on that bucket.

```shell
gspot ignore supabase/storage-policies --rule storage.buckets.avatars --reason "A separate migration creates the policy."
gspot unignore supabase/storage-policies --rule storage.buckets.avatars
```

| Check                                                                                                                                                                                                                    | Fingerprint                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `supabase/storage-policies`                                                                                                                                                                                              | `storage.buckets.<bucket>`, the table of the bucket in the Supabase config                                    |
| `postgres/foreign-key-indexes`                                                                                                                                                                                           | `<schema>.<table>(<columns>)`, the table of the foreign key and its columns, joined by a comma and a space    |
| `postgres/trivial-functions`, `postgres/function-size`, `postgres/function-shape`, `postgres/function-declarations`, `postgres/dynamic-sql`, `postgres/definer-search-path`, and a function finding of `postgres/grants` | `<schema>.<function>(<argument types>)`, the function and the types of its input arguments, joined by a comma |
| `secrets/gitleaks-staged` and `secrets/gitleaks-pushed`                                                                                                                                                                  | The value that Gitleaks gives, which holds the line of the finding                                            |
| A `[[command_check]]` that sets `fingerprint` in `output.fields`                                                                                                                                                         | The value of that field in the JSON output of the command                                                     |

For a full run, the PostgreSQL and Supabase checks that use fingerprints can report `stale-ignore` when the object
passes the check. Remove the exception. If an object name appears in several scopes, add `--paths`
to limit the match.

To approve one change to an import rule, use the
[change ID from `gspot/weakenings`](/docs/gspot-toml/#changes-that-need-a-reason).

## Ignore a lint rule

Use the check ID, rule, and matching paths. To undo the change, repeat those selectors with `gspot unignore`.

```shell
gspot ignore javascript/eslint --rule no-console --paths "scripts/**" --reason "Scripts print results to the terminal."
gspot unignore javascript/eslint --rule no-console --paths "scripts/**"
```

Leaving out `--paths` covers every file. Leaving out `--rule` covers every rule in that check.
A finding without a file, such as one in a commit message, takes no path.
Stage `gspot.toml` and any generated changes with your code. The commit hook reads the staged settings.

## Choose the paths

`--paths` accepts a file, folder or pattern relative to the current folder. gspot saves paths relative to
the Git root. Each new path must match a file. A matching folder includes its descendants.

Quote patterns so your shell leaves them alone. Use `/` between folders in a pattern, including on Windows.
A backslash before a wildcard makes it literal. Repeat `--paths` to select more paths. A comma is part of the path.

- If a folder named `{a,b}` exists, `--paths '{a,b}/*.sql'` matches its SQL files. Otherwise, it matches
  SQL files under `a` and `b`.
- If `a?b.sql` is both a file name and a pattern matching `acb.sql`, gspot asks you to choose.
  Use `--paths 'a\?b.sql'` for the literal file or `--paths '*.sql'` for every SQL file in that folder.

`gspot unignore` can remove a saved path after the file disappears. If the argument matches both a pattern
and an escaped name, remove the escaped name first.

## Ignore a dependency advisory

An advisory can have several IDs. Copy the one the finding uses as its rule. Record the review that justifies
the exception. Remove it when you update the package.

```shell
gspot ignore dependencies/osv-scanner --rule '<advisory-id>' --reason "<why>"
gspot unignore dependencies/osv-scanner --rule '<advisory-id>'
```

## Ignore paths without a check

A path-only exception can affect many checks. Secret scans still run.

```shell
gspot ignore --paths "fixtures/**" --reason "Fixtures copy upstream files byte for byte."
gspot unignore --paths "fixtures/**"
```

Most checks already skip binary files, generated code, and vendored files.
[Secret scans](/docs/security/#when-gspot-finds-a-secret) still read generated and vendored files.
Dependency checks still need lockfiles. For generated or vendored files that Knip reports as unused,
mark their roles in Git.

```text title=".gitattributes"
src/api/schema.ts linguist-generated
lib/upstream/** linguist-vendored
```

## Remove an exception

Review `gspot check --verbose` for the exceptions that apply. Keep the same `--rule` and `--paths` when removing
one record. `gspot unignore <check>` alone removes every exception for that check.
Run the check again after the change.
