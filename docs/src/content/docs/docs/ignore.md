---
title: Ignore findings
description: "Fix the code first. To let something pass, use the narrowest ignore that works, and give it a reason."
---

Use the narrowest row that works:

| You want to let pass                                        | Do this                                                                                               | Where the reason goes                                                                       |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| One place in the code                                       | [A suppression comment](#suppress-one-line) of the tool                                               | `reason:` in the comment                                                                    |
| One check, lint rule, or finding, or some paths             | `gspot ignore '<check>' [--rule '<rule-or-fingerprint>'] [--paths '<path>']`                          | `--reason`                                                                                  |
| Some paths in every check but the secret scans              | `gspot ignore --paths '<path>'`                                                                       | `--reason`                                                                                  |
| A whole language or tool                                    | `gspot remove <configuration>`                                                                        | `--reason`                                                                                  |
| A higher limit, or one more allowed value                   | `gspot set <setting> <value>`                                                                         | `--reason`, when the `needs a reason when` column of `gspot list settings` names the change |
| Some names, one package's license, or one Swift target      | Write a `[[naming.exception]]`, `[[licenses.allowed_package]]`, or `[[coverage.swift_target]]` record | `reason =` in the record                                                                    |
| The level, the Git hooks, or the rule files                 | `gspot set level basic`, `hooks.enabled false`, or `rule_files.enabled false`                         | `gspot ignore gspot/weakenings --rule '<level, hooks, or rule-files>' --reason "<why>"`     |
| A wider import rule, or new options for a shipped lint rule | Change `[[import_rule]]`, `javascript.import_boundaries`, or `tools.eslint.rules`                     | `gspot ignore gspot/weakenings --rule '<import-rule or rule-options>' --reason "<why>"`     |

A reason has two or more words. You cannot suppress a size or complexity limit, so raise it with `gspot set`. You cannot
remove a configuration that is always on, such as `spelling`, so ignore its checks. The check `gspot/weakenings` runs at
push and in CI, and fails a weaker `gspot.toml` that has no reason, as
[Changes that need a reason](/docs/gspot-toml/#changes-that-need-a-reason) shows.

`--skip` and `git commit --no-verify` affect one run, and the next run reports the same findings, so they are not a way
to adopt gspot.

## Suppress one line

To turn off a rule on one line, use the tool's own comment with a reason:

```javascript
// eslint-disable-next-line no-console -- reason: the command prints its result
```

`gspot/suppressions` fails on a suppression with no reason, and on one that lifts a size or complexity limit.
[Checks](/docs/reference/checks/) lists the form for each tool.

## Ignore a lint rule

`gspot ignore` saves the ignore in `gspot.toml` with your reason:

```shell
gspot ignore javascript/eslint --rule no-console \
  --paths "scripts/**" \
  --reason "Scripts print their results to the terminal."
```

:::note
An ignore also hides new findings of that rule in those paths, so name the rule and the paths.
:::

Leave out `--rule` to ignore the whole check, and `--paths` to cover every file. A finding that names no file, such as
one in a commit message, needs an ignore without `--paths`. gspot rejects a rule name that the tool does not know, except for the checks
that give a fingerprint, which take it in place of a rule name. A check that names no lint rules takes `--paths`
instead. A commit reads `gspot.toml` as you staged it, so stage `gspot.toml` and the generated files that the command
wrote with your change.

To cover one finding alone, give `--rule` its fingerprint. These checks give one, and `gspot check --json` prints it
for each finding:

| Check                                                                                                                                                                                                                    | Fingerprint                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `supabase/storage-policies`                                                                                                                                                                                              | `storage.buckets.<bucket>`, the table of the bucket in the Supabase config                                    |
| `postgres/foreign-key-indexes`                                                                                                                                                                                           | `<schema>.<table>(<columns>)`, the table of the foreign key and its columns, joined by a comma and a space    |
| `postgres/trivial-functions`, `postgres/function-size`, `postgres/function-shape`, `postgres/function-declarations`, `postgres/dynamic-sql`, `postgres/definer-search-path`, and a function finding of `postgres/grants` | `<schema>.<function>(<argument types>)`, the function and the types of its input arguments, joined by a comma |
| `secrets/gitleaks-staged` and `secrets/gitleaks-pushed`                                                                                                                                                                  | The value that Gitleaks gives, which holds the line of the finding                                            |
| A `[[command_check]]` that sets `fingerprint` in `output.fields`                                                                                                                                                         | The value of that field in the JSON output of the command                                                     |

Of these checks, `supabase/storage-policies` and the `postgres` ones start the message of each finding with its
fingerprint. For them, `gspot ignore` refuses a `--rule` value that is neither a rule nor of the form of the
fingerprint. To ignore the finding of the `avatars` bucket:

```shell
gspot ignore supabase/storage-policies --rule storage.buckets.avatars --reason "<why>"
```

In a run of every file, these `supabase` and `postgres` checks report each ignore whose fingerprint hid no finding as
`stale-ignore`, such as the ignore of a dropped function. Remove such an ignore with `gspot unignore`.

A fingerprint names the object, not the scope that holds it. In a repository with several scopes, add `--paths` to narrow
the ignore to one scope.

## Choose the paths

`--paths` takes a file, a folder, or a glob pattern, relative to your current folder, and gspot saves it relative to the
root folder of the repository. Each path must match at least one file. A path that matches a folder covers the files
below it, so `fixtures/*` covers every file below `fixtures`. To give more paths, repeat the option, as in
`--paths "scripts/**" --paths "fixtures/**"`, because a comma stays part of the path.

## Ignore a dependency advisory

One vulnerability can have several advisory IDs, one from each database that lists it. gspot reports it once, under
the first ID, and lists the others in the message. To ignore it, give the ID that the finding prints as the rule:

```shell
gspot ignore dependencies/osv-scanner --rule '<advisory-id>' --reason "<why>"
```

## Ignore paths without a check

To keep some files out of every check but the secret scans, leave out the check ID:

```shell
gspot ignore --paths "fixtures/**" --reason "Fixtures copy upstream files byte for byte."
```

You do not need an ignore for the files that `.gitignore` excludes, or for these files, which most checks skip:

- generated files, which start with a comment such as `@generated` or `// Code generated by ... DO NOT EDIT.`
- vendored files, which are copies of code from other projects: license files, and files in a folder named `vendor`,
  `third_party`, `third-party`, `node_modules`, `Pods`, `Carthage`, or `.build`
- binary files
- files that `.gitattributes` marks `linguist-generated` or `linguist-vendored`, which needs no reason

Secret scans still read generated and vendored files, apart from the paths that
[Gitleaks skips](/docs/security/#when-gspot-finds-a-secret). Dependency checks still read lockfiles. `javascript/knip`
still reports a generated or vendored file when nothing imports it, so mark that file in `.gitattributes`, as you do to
skip other generated or vendored files:

```text title=".gitattributes"
src/api/schema.ts linguist-generated
lib/upstream/** linguist-vendored
```

To see which checks read a file and which ignores cover it, run `gspot explain ./<path>`.

## Remove an ignore

After you fix the old code, remove the ignore. `--rule` and `--paths` narrow what goes, and `gspot unignore '<check>'`
removes every ignore of that check:

```shell
gspot unignore javascript/eslint --rule no-console --paths "scripts/**"
```

An ignore with no check goes with `gspot unignore --paths '<path>'`. `gspot unignore` takes a path that matches no file,
so it works after you delete the files.

`gspot check --verbose` lists each ignore that applies, with its reason.
