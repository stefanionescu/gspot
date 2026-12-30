---
title: Copy settings
description: "You can reuse another project's check level, lint rules, and limits when you set up a new project."
---

gspot imports settings once. Paths and commands that belong to the original project stay there.

## Preview the settings

From the Git root, pass the path to a local `gspot.toml` you trust. This example uses a sibling project named `api`.

```shell
gspot scan --from ../api/gspot.toml
```

gspot combines the listed configurations with the ones it detects in your project.
It respects `removed_configurations`. Use `--level` to override the copied level.
`--from` and `--configurations` are separate choices. To change the list, edit a copy of the file first.

The copy includes shared settings such as limits and their reasons, naming, coverage, word lists, and lint rules.
An exception for a whole check or rule can carry over. Review it before setup.
The project's formatter settings can override the template. Check the formatting section of the report.

## Review excluded settings

The report lists omitted settings under `left out of <file>`.

- Paths, scopes, import rules, local plugins and exceptions for specific files belong to the source project.
- Command checks and settings that run code stay local. Set up CI separately.
- When no selected configuration reads a setting or exception, gspot lists it with that reason.
  Add the configuration you need, then set the value in the new project.

## Apply the settings

[Commit the configs that setup replaces](/docs/migrate/). The next command deletes those files without
asking again. Use the same file and options that you previewed.

```shell
gspot init --from ../api/gspot.toml
```

A configuration without matching files can still supply agent rules. Its file checks report `skipped (no-files)`.
