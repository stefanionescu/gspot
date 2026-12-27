---
title: Set up your editor
description: "Find the config files your editor can load and verify that saved files pass the same checks."
---

Point your editor at the tool settings that gspot generates.

Run `gspot install` in the clone. It installs the plugins that the generated configs load.
Run `gspot doctor` to check that the tools are ready.

## How editors find the generated config files

Open the project root in your editor. These files load the settings under `.gspot/`.

| Tool         | Pointer file                                 |
| ------------ | -------------------------------------------- |
| ESLint       | `eslint.config.mjs`                          |
| Prettier     | `prettier.config.mjs`                        |
| Stylelint    | `.stylelintrc.yml`, at the root only         |
| markdownlint | `.markdownlint.jsonc`                        |
| Ruff         | `ruff.toml`                                  |
| basedpyright | `pyrightconfig.json`                         |
| SwiftLint    | `.swiftlint.yml`, also in Swift test folders |

Editors that read `.editorconfig` also use the project's indentation and line endings.
If ESLint or Prettier reports different results in the editor, compare the tool version and config path in the
extension's output with `gspot check --only javascript/eslint,format/prettier --verbose`.

For a project without its own ESLint dependency, point the [VS Code ESLint extension](https://github.com/microsoft/vscode-eslint)
at the packages gspot installed.

```json title=".vscode/settings.json"
{
    "eslint.nodePath": ".gspot/node_modules"
}
```

## Tools without a pointer file

These extensions accept an explicit config path. Choose the ones you use and copy their settings into the
workspace file.

| Tool                      | VS Code extension                                                               |
| ------------------------- | ------------------------------------------------------------------------------- |
| Taplo                     | [Even Better TOML](https://github.com/tamasfe/taplo/tree/master/editors/vscode) |
| typos                     | [typos-lsp](https://github.com/tekumara/typos-lsp)                              |
| Vale, which runs at `all` | [Vale VSCode](https://github.com/chrischinchilla/vale-vscode)                   |
| SQLFluff                  | [vscode-sqlfluff](https://github.com/sqlfluff/vscode-sqlfluff)                  |
| SwiftFormat               | [vscode-swiftformat](https://github.com/vknabel/vscode-swiftformat)             |

```json title=".vscode/settings.json"
{
    "evenBetterToml.taplo.configFile.path": ".gspot/configurations/toml/taplo.toml",
    "typos.config": ".gspot/configurations/spelling/typos.toml",
    "vale.valeCLI.config": ".gspot/configurations/prose/vale.ini",
    "sqlfluff.config": ".gspot/configurations/sql/sqlfluff.cfg",
    "swiftformat.configSearchPaths": [".gspot/configurations/swift/swiftformat"]
}
```

Save a file and run its check. For a TOML file, use `gspot check --only toml/taplo <file>`.
If formatting differs, check the extension's path against the [generated files](/docs/reference/generated-files/).
Adding another tool config can trigger `gspot/conflicting-configs`.

## Validate `gspot.toml`

Use the [JSON Schema for `gspot.toml`](/gspot.schema.json) for suggestions in the editor.
The online schema can differ from the version in your project. Run `gspot list settings` with the installed CLI
to check which settings it accepts.
