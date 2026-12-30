---
title: Import linter settings
description: "During setup, gspot imports supported settings from your existing tools and replaces their configuration files."
---

**Commit your configuration files first.** Run a scan and review the deletion list before running `gspot init`.
Setup deletes the files it replaces without another prompt. Each file needs an unchanged copy in `HEAD`.

To read an earlier version, run `git show <commit>:<path>`.
To recover a file, save any new edits first, then run `git restore --source=<commit> -- <path>`.

## Preview the changes

Install the project dependencies. [Scan a copy](/docs/quickstart/#try-gspot-on-a-copy) of a project you trust.
The scan can load your formatter and linter configs. Use the same level and selection options for scan and init.

```shell
gspot scan --level all
```

If you pass `--configurations`, include all configurations that detection requires.
To start from a shared settings file, use [`--from`](/docs/copy-settings/) instead.

Review three parts of the report.

1. **Settings.** Read `What gspot init would carry over and drop`. Check the formatter options,
   path exclusions and rule differences before changing tools.
2. **Files.** Review `delete` alongside `write`. Check `change` for edits to shared files such as
   `.gitattributes` and `package.json`. Inspect the sections under `keep` that need manual changes.
3. **Commands.** Look for scripts, hooks and CI jobs under [`Commands that would break`](#commands-that-would-break).

When the plan matches your project, follow [Set up gspot](/docs/quickstart/#set-up-gspot).
For the example above, use `gspot init --level all`. Review the diff before committing.

## Formatter settings

The `what init carries` section lists the settings that setup copied and the ones it dropped.

- Prettier supplies indentation, width, quotes, semicolons, trailing commas, `bracketSpacing`, `arrowParens`
  and `proseWrap`. Setup converts matching overrides into `[[format.override]]` records.
- EditorConfig supplies indentation, width, and quote type. `unset` leaves the option out.
  A width of `off` appears in the dropped settings.
- Ruff supplies `line-length`, `indent-width`, `format.indent-style` and `format.quote-style` for Python.

Setup reads Prettier configs at the root and in each scope. Loading a JavaScript or TypeScript config runs its code.
If the file cannot load, check the report and set the missing values in `gspot.toml`.

For existing code, setup uses formatter defaults for missing options and can write overrides for Python, SQL, and Swift.
If the scan lists many files under `Formatting`, compare [the width and indentation settings](/docs/reference/gspot-toml/#format.print_width)
with your project before running a fixer.

## Ignored paths

Setup converts matching paths in `.prettierignore`, `.eslintignore`, Ruff's `exclude` and `extend-exclude`,
and Pyright's `include` and `exclude` into `[[ignore]]` records. Review the dropped patterns.
A pattern that starts with `!` or matches no files needs a separate decision.

## Lint rules

Read the comparison for each replaced config.

| Group                                 | What to do                                                                         |
| ------------------------------------- | ---------------------------------------------------------------------------------- |
| covered                               | Keep the matching rule.                                                            |
| carried over                          | Check the options written to `gspot.toml`.                                         |
| other options, to set after init      | [Set the options](/docs/lint-rules/) you need.                                     |
| needs a reason                        | Fix the finding or review the proposed [exception](/docs/ignore/).                 |
| keep with a plugin record             | Review the plugin code before adding a [plugin record](/docs/lint-rules/#plugins). |
| keep with a command check of your own | Add a [command check](/docs/command-checks/) if you still need the rule.           |
| dropped                               | Decide how to replace a rule that gspot cannot configure.                          |

`gspot scan` installs the plugins before comparing ESLint and Stylelint rules.
`gspot init` plans the changes before installing the plugins, so the reports can differ.

| Tool         | Compared by       | `gspot.toml` setting       |
| ------------ | ----------------- | -------------------------- |
| Ruff         | init and scan     | `tools.ruff.rules`         |
| markdownlint | init and scan     | `tools.markdownlint.rules` |
| commitlint   | init and scan     | `tools.commitlint.rules`   |
| ESLint       | `gspot scan` only | `tools.eslint.rules`       |
| Stylelint    | `gspot scan` only | `tools.stylelint.rules`    |

Setup reads Ruff and markdownlint configs at the root. If the root has several, it uses the one the tool selects.
It skips markdownlint script configs such as `.markdownlint.cjs`. Check the deletion list for settings that need
manual migration.

## `Commands that would break`

Setup leaves your scripts, hooks and CI steps for you to edit. The `lint commands` section points to the lines.
Check `package.json`, lint-staged, mise tasks, pre-commit hooks and CI jobs. Replace duplicate lint commands with
`gspot check` or remove the unused calls. In a [monorepo](/docs/monorepos/#monorepo-task-runners), run it once at the root.

Review the old folders under `lint folders` before deleting anything. Keep scripts that still have callers.

## Old tool configs found after init

A new configuration or a higher level can activate a tool with a config of its own.
Move the settings you still use into `gspot.toml` before removing that file.
Run `gspot install`, then `gspot check --only gspot/conflicting-configs` to verify the change.
