---
title: Run checks
description: "Read a failed check, choose files, apply one fix and verify the result."
---

Run `gspot check` to see what needs attention.

For example, this excerpt shows a formatting problem in one file.

```text
failed   format/prettier  1 finding
  src/old.ts  Not formatted the way Prettier formats it.
```

`format/prettier` is the check ID. The next line names the file and the problem. If the tool reports a line,
column or lint rule, the finding includes them. A [scope](/docs/concepts/#scopes) appears before the check ID.

## Explain a finding

Read the `help:` line or ask gspot about the check. Apply the fix to the named file, inspect the change,
then run the check again.

```shell title="Fix the file and check it again"
gspot explain format/prettier
gspot check --only format/prettier --fix src/old.ts
git diff -- src/old.ts
gspot check --only format/prettier src/old.ts
```

The report includes a `fix:` command when a fixer is available. The `rerun:` line repeats the check.
For more detail, ask about a rule, setting, or file.

| Command                                  | What you learn                                                |
| ---------------------------------------- | ------------------------------------------------------------- |
| `gspot explain javascript/eslint eqeqeq` | What the rule reports and how to configure it                 |
| `gspot explain limits.max_file_lines`    | The current limit, its default and where the value comes from |
| `gspot explain old.ts`                   | Which checks and exceptions apply to the file                 |

## Choose what to check

Paths, `--staged` and `--base` select files. Without those options, gspot reads the working tree, including
edits you have yet to stage.

| Command                          | Files                                                            |
| -------------------------------- | ---------------------------------------------------------------- |
| `gspot check old.ts tests/`      | The file and folder relative to your current folder              |
| `gspot check --staged`           | The staged changes, as Git will commit them                      |
| `gspot check --base origin/main` | Changes since `origin/main`, including local edits and new files |

Use `--only` to select checks and `--skip` to leave checks out. Separate check IDs with commas or repeat
the option. Use `--only commit` or `--only push` for one stage at the project's level.

```shell
gspot check --staged --only commit
gspot check --only format/prettier,docs/lychee
gspot check --skip format/prettier
```

Naming a check can run it outside your [level](/docs/concepts/#levels). If the check needs tools that your level
leaves out, the report lists the missing tools. File selection still applies. A named check can skip a
`--base` run when none of its inputs changed.

## Checks that read the whole project

A type checker such as `typescript/tsc` needs the rest of the project to resolve imports. When you give paths,
gspot filters the findings to those paths. Staged and pushed changes can also break other files, so those runs
include findings outside the changed files.

## Fix findings automatically

Limit `--fix` to the files you intend to change. Without paths, it can rewrite files throughout the project.
`--fix` and `--staged` cannot run together. Review the diff and stage the changes yourself. If a fixer fails, read the error and run the check again with
`--verbose` for the tool output.

`gspot check --fix` also refreshes stale generated files. Run `gspot install` when you need new tools or tool lockfiles.
For your own checks, [add a fix command](/docs/command-checks/#add-a-fix-command).

## Statuses and exit codes

| Status     | Meaning                                                                 | Exit code     |
| ---------- | ----------------------------------------------------------------------- | ------------- |
| `passed`   | The check found no problems.                                            | 0             |
| `skipped`  | The check did not run. The report gives the reason.                     | 0             |
| `failed`   | Findings remain.                                                        | 1             |
| `missing`  | A required tool, environment or service is unavailable.                 | 2             |
| `error`    | The check stopped with an error. Earlier findings remain in the report. | 2             |
| `canceled` | SIGHUP, Ctrl-C or SIGTERM stopped the run.                              | 129, 130, 143 |

Use `--verbose` to show every finding, passed and skipped checks, commands, and ignored findings.
Use [`--json`](/docs/reference/json-output/#gspot-check) for the full report in a script.
