---
title: Change settings
description: "Inspect a value, change it in gspot.toml, undo a change and find out when to reinstall tools."
---

Run `gspot list settings` to see the settings that apply to your project.

## See the current settings

```shell
gspot list
gspot list settings
gspot explain limits.max_file_lines
```

`gspot list` shows configurations and check status. `gspot list settings` shows each value, where it came from
and when you need a reason to change it. Add `--json` to see each scope.
Use `gspot explain` for one setting or browse the [settings reference](/docs/reference/gspot-toml/).

## Change a setting

To wrap formatted code at 100 columns, check the current width first. Then set the new width.

```shell
gspot explain format.print_width
gspot set format.print_width 100
git diff
```

`gspot set` updates `gspot.toml` and regenerates the affected tool configs. It keeps your comments and setting order.
A file with a matching [format override](/docs/reference/gspot-toml/#format.override.print_width) can use a different width.

If the key was absent, remove it to restore the inherited value or default.

```shell
gspot unset format.print_width
```

If the project already had an explicit value, restore it with `gspot set`. To limit a change to one folder,
use [`--scope <path>`](/docs/monorepos/#settings-in-a-scope).

- **Lists.** `gspot set` replaces the list. Include every item to keep.
  Use `gspot unset <setting> <item>` to remove one entry.
- **Tables.** Pass an inline TOML table to add or update keys. Use `gspot unset <setting> <key>` to remove one key.
  Include the words and a reason when setting `spelling.allowed_words`.
- **Command arguments.** Put `--` before values that start with a dash.

```shell
gspot set ci.setup_command -- bun install --frozen-lockfile
gspot unset ci.setup_command
```

## Add or remove a configuration

Add the Vitest configuration and install the tools if your project uses Vitest.

```shell
gspot add vitest
gspot install
```

If you stop using Vitest, remove its configuration. Remove dependent configurations first.

```shell
gspot remove vitest --reason "The project now uses Jest."
```

`gspot remove` stores the name and reason under `removed_configurations`. It lists settings and exceptions
that no scope still needs and deletes them. Adding the configuration again starts with its defaults.
Recover earlier values from Git. Configurations that apply to every project stay on.

## When files of a new kind appear or go

Run `gspot check --only gspot/detected-configurations`. If a new file or dependency needs a configuration,
the finding names the `gspot add` command. Run it and then `gspot install`.

Deleting the last matching file leaves the configuration and settings in place. Checks without inputs skip the run.

## Changes that need a reason

Settings such as limits or lists of allowed hosts can make a check less strict. Read the condition in
`gspot list settings`. Supply at least two words that explain the change.

```shell
gspot set limits.max_function_lines 80 --reason "The parser follows one state machine."
```

The reason stays with the value. `gspot unset limits.max_function_lines` removes both.

An empty list can change what a check does. An empty `licenses.allowed` turns off license checks.
An empty `docker.allowed_registries` allows every registry. An empty `dependencies.allowed_registries` blocks them all.

Before a push and in CI, `gspot/weakenings` compares your settings with the base revision.
To check the last commit locally, use `gspot check --only gspot/weakenings --base HEAD^`.
When the base has no `gspot.toml`, the check skips the comparison.

Review new exceptions, lower limits on coverage, higher limits on size, removed configurations, and wider import permissions.
The check also reports disabled hooks or rule files and some changes to ESLint options.

Use `gspot set --reason` on a setting that accepts a reason. For a new import permission, copy the specific change ID
from the finding. For example, this exception covers one direction between two layers.

```shell
gspot ignore gspot/weakenings --rule 'import-rule:app->store' --reason "The app loads the store."
gspot unignore gspot/weakenings --rule 'import-rule:app->store'
```

The second command removes the exception. The `level`, `hooks`, `rule-files` and `rule-options` rules cover later
changes of the same kind. Review the scope before approving one. gspot refuses an exception for the entire check.

## Edit records by hand

Use `gspot ignore` for `[[ignore]]`. Commands that take `--scope` can add a `[[scope]]` for a project folder.
Edit these records in `gspot.toml`.

| Record                          | Holds                                                        |
| ------------------------------- | ------------------------------------------------------------ |
| `[[command_check]]`             | A command of your own, run as a check.                       |
| `[[import_rule]]`               | A layer of your code and the layers it may import.           |
| `[[format.override]]`           | Formatting for some files.                                   |
| `[[naming.exception]]`          | Names that the naming checks accept in some files.           |
| `[[tools.eslint.override]]`     | ESLint rule options or a runtime for some files.             |
| `[[tools.eslint.plugins]]`      | ESLint rules from a plugin.                                  |
| `[[tools.stylelint.plugins]]`   | Stylelint rules from a plugin.                               |
| `[[javascript.banned_imports]]` | An import to refuse, and what to import instead.             |
| `[[coverage.swift_target]]`     | The coverage minimum of one Swift target.                    |
| `[[licenses.allowed_package]]`  | One package version allowed under a license you reviewed.    |
| `[[json.schemas]]`              | A JSON Schema for data files that SchemaStore does not know. |

`gspot set` and `gspot unset` also take `javascript.banned_imports` and the two plugin lists, as one inline TOML list.

After a manual edit, preview the changes. Run `gspot install` to write them and install any new tools.

```shell
gspot check --only gspot/generated-files --verbose
gspot install
```

Keep each inline TOML table on one line. [Validate the file in your editor](/docs/editors/#validate-gspottoml).

## Accept a banned name

At level `all`, `naming/identifiers` flags words such as `helper` in variable names.
Use [`naming.banned_words`](/docs/reference/gspot-toml/#naming.banned_words) to add words or
[`naming.terms`](/docs/reference/gspot-toml/#naming.terms) to specify replacements.

If an external API requires an exact name, limit the exception to that name, file, and category.

```toml title="gspot.toml"
[[naming.exception]]
paths = ["helper.js"]
categories = ["variables"]
allowed_names = ["helperCommand"]
reason = "An external API requires this exact name."
```

## What settings cannot change

A gspot release pins the tool versions. The level selects the rules. You can add Ruff rules with `tools.ruff.rules`,
use [ESLint or Stylelint plugins](/docs/lint-rules/#plugins) or add [Semgrep rules](/docs/security/#semgrep).

Shipped checks have fixed stages and findings fail the check. Use a [command check](/docs/command-checks/)
to run your own tool at a stage you choose.
