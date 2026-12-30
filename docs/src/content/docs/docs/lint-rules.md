---
title: Lint rules
description: "A check can run many rules. You can change one rule without turning off the rest of the check."
---

The project level selects the initial rules. You can change rule options in `gspot.toml`.
After installing the tools, use `gspot explain` to look up a rule. This example looks up `eqeqeq` in ESLint.

```shell
gspot explain javascript/eslint eqeqeq
gspot explain css/stylelint color-no-invalid-hex
gspot explain python/ruff F401 --verbose
```

For `F401`, Ruff explains why unused imports matter and how to remove them.
See the [verbose JSON example](/docs/reference/json-output/#gspot-explain) to read the same explanation in a program.

Change an option to change what a rule reports. To accept a finding for a specific file or line,
[record an exception](/docs/ignore/) instead. Run `gspot check --only <check> <file>` to verify the result.

| Tool                  | Setting                                              | Takes                              |
| --------------------- | ---------------------------------------------------- | ---------------------------------- |
| ESLint                | `tools.eslint.rules`                                 | An option array for each rule ID   |
| ESLint for some files | `[[tools.eslint.override]]` with `paths` and `rules` | The same, for the files of `paths` |
| Stylelint             | `tools.stylelint.rules`                              | The options of each rule           |
| markdownlint          | `tools.markdownlint.rules`                           | An option table for each rule ID   |
| Ruff                  | `tools.ruff.rules`                                   | Rule codes or prefixes to add      |
| commitlint            | `tools.commitlint.rules`                             | The options of each rule           |
| commitlint            | `commits.types` and `commits.scopes`                 | The accepted values                |

## ESLint

The `eqeqeq` rule reports `value == null` when it requires strict equality.
To allow `==` only for comparisons with `null`, set the rule options.

```shell
gspot set tools.eslint.rules '{ eqeqeq = ["always", { null = "ignore" }] }'
```

Review `git diff -- gspot.toml`. To remove the override, run `gspot unset tools.eslint.rules eqeqeq`.

Supply an option array for a rule that runs at your level. A severity such as `off` or `warn` is invalid.
If the rule needs a different level or a plugin, check the error from `gspot set` or `javascript/eslint`.

Changing options that gspot supplies can trigger `gspot/weakenings`.
[Review the change](/docs/gspot-toml/#changes-that-need-a-reason) before pushing.

## Options shared by several rules

Some rules read settings outside the rule table. Change the setting that owns the option.

| Rules                                                                                                                    | Setting                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `max-lines`, `max-lines-per-function`, `max-params`, `max-depth`, `max-statements`, `max-nested-callbacks`, `complexity` | The matching key of [limits](/docs/reference/gspot-toml/#limits)                                              |
| `gspot/no-trivial-functions`                                                                                             | `limits.trivial_function_statements`                                                                          |
| `gspot/no-trivial-files`                                                                                                 | `structure.reexports` and `limits.max_index_exports`                                                          |
| `gspot/no-identical-functions`                                                                                           | `structure.min_duplicate_lines`                                                                               |
| `no-restricted-imports`                                                                                                  | `javascript.banned_imports`                                                                                   |
| `gspot/import-boundaries`                                                                                                | `javascript.import_boundaries`, see [Import rules](/docs/import-rules/#keep-relative-imports-inside-a-folder) |
| `n/file-extension-in-import`                                                                                             | `javascript.import_extension`                                                                                 |

## Plugins

A plugin runs code during linting. Review it first. Use either a tracked JavaScript module in the project or
an npm package pinned to an exact version.

For example, this local rule flags the identifier `legacyFetch`.

```javascript title="tools/lint/plugin.mjs"
export default {
    rules: {
        'no-legacy-api': {
            meta: { type: 'problem', schema: [] },
            create(context) {
                return {
                    Identifier(node) {
                        if (node.name === 'legacyFetch') context.report({ node, message: 'Use the current API.' });
                    },
                };
            },
        },
    },
};
```

```toml
[[tools.eslint.plugins]]
name = "local"
path = "tools/lint/plugin.mjs"
rules = { "no-legacy-api" = [] }
```

Use a `.js` or `.mjs` module with a default export. Give it a prefix that gspot does not use.
ESLint reports the example as `local/no-legacy-api`.

For an npm plugin, replace `path` with `package` and `version`. The following examples use placeholder package names.

```toml
[[tools.eslint.plugins]]
name = "acme"
package = "eslint-plugin-acme"
version = "1.2.3"
rules = { "no-legacy-api" = [] }
```

Stylelint plugins name their own rules. Omit `name`.

```toml
[[tools.stylelint.plugins]]
package = "stylelint-acme"
version = "1.2.3"
rules = { "acme/no-red" = true }
```

Run `gspot install` after changing a plugin record. It installs npm plugins alongside the lint tools in
`.gspot/node_modules/`. Each rule you turn on can fail the check.

## Ruff

Use `tools.ruff.rules` to add codes or prefixes at either level. Set the
[limits](/docs/reference/gspot-toml/#limits) for complexity or parameter count.
Use `python.docstring_convention` to choose the pydocstyle convention.

## Stylelint

This example requires long hexadecimal colors such as `#ffffff` and allows the `@container` rule.

```toml
[tools.stylelint.rules]
color-hex-length = "long"
at-rule-no-unknown = [true, { ignoreAtRules = ["container"] }]
```

## markdownlint

Give each rule an option table. This example makes MD024 report repeated headings anywhere in a document,
even under different parents.

```toml
[tools.markdownlint.rules]
MD024 = { siblings_only = false }
```

[Tool options](/docs/reference/gspot-toml/#tools) lists the accepted fields.
