---
title: Copy settings
description: "Preview another project's settings, apply them once and review the values that stay local."
---

Pass another project's `gspot.toml` to `gspot init --from`.

Use a local copy you trust. Preview it first. If the report matches what you want,
[commit the configs that setup replaces](/docs/migrate/) and run init with the same file.

```shell
gspot scan --from ../api/gspot.toml
gspot init --from ../api/gspot.toml
```

gspot combines the listed configurations with the ones it detects in your project.
It respects `removed_configurations`. Use `--level` to override the copied level.
`--from` and `--configurations` are separate choices. To change the list, edit a copy of the file first.

The copy includes shared settings such as limits and their reasons, naming, coverage, word lists, and lint rules.
An exception for a whole check or rule can carry over. Review it before setup.
The project's formatter settings can override the template. Check the formatting section of the report.

Read `left out of <file>` to see what stayed behind.

- Paths, scopes, import rules, local plugins and exceptions for specific files belong to the source project.
- Command checks and settings that run code stay local. Set up CI separately.
- When no selected configuration reads a setting or exception, gspot lists it with that reason.
  Add the configuration you need, then set the value in the new project.

The copy happens once. Later edits to the source file leave your project unchanged.
A configuration without matching files can still supply agent rules. Its file checks report `skipped (no-files)`.
