---
title: Monorepos
description: "A monorepo contains several projects in one Git repository. You can share settings and still run different checks in each folder."
---

A **scope** gives a folder its own configurations and settings. For example, you can check Python in `api/` and TypeScript in `web/`.

`gspot scan` lists folders with tracked project files such as `package.json`, `pyproject.toml` or `Package.swift`.
Review the proposed scopes before setup.

## Declare scopes

Suppose `api/` serves orders and `worker/` runs background jobs. Both use Python. The root sets a file length limit.
The API uses a shorter limit.

```toml title="gspot.toml"
level = "all"
configurations = ["python"]

[limits]
max_file_lines = 250

[[scope]]
path = "api"
configurations = ["python"]
limits.max_file_lines = 200

[[scope]]
path = "worker"
configurations = ["python"]
```

After editing the scopes, run `gspot install`. Use `gspot check api` to check the service.

## Which scope a file belongs to

The deepest matching scope owns a file. Files outside the scopes belong to the root.

| File                   | Scope    | File length limit |
| ---------------------- | -------- | ----------------- |
| `data.py` in `scripts` | Root     | 250 lines         |
| `orders.py`            | `api`    | 200 lines         |
| `jobs.py`              | `worker` | 250 lines         |

To see which scope and checks apply to a file, use `gspot explain`. Prefix the path with `./` when its name
also identifies a configuration or check.

```shell title="Check the scope of orders.py"
gspot explain ./api/orders.py
```

With 211 lines of code in each file, `gspot check --only structure/long-files` reports only `orders.py`.

## Settings in a scope

Use a path from the Git root for `--scope`. Paths passed to `gspot check` and `--paths` start in the current folder.
With no paths, `gspot check` checks the entire project even from a subfolder.

To change the API limit, then restore the inherited limit, run these commands.

```shell
gspot set limits.max_file_lines 180 --scope api
gspot unset limits.max_file_lines --scope api
```

The first explicit value replaces the shipped default. Child scopes inherit settings from the root and enclosing scopes.

- A single value, command or list of records replaces the parent value.
- Ordinary lists such as `test_files` add entries without duplicates.
- Tables such as `spelling.allowed_words` merge keys.
- A setting that disables a check with an empty list can clear an inherited list.

Use `gspot list settings --json` to review the values by scope.
[Scope settings](/docs/reference/gspot-toml/#scope) lists the keys you can change.

## Monorepo task runners

Run `gspot check` once at the root. A command in every workspace repeats the checks.
If a task runner caches the result, include `gspot.toml` and `.gspot/**` in its inputs so a rule change invalidates the cache.
For a root lint task, see the [Turborepo task configuration](https://turborepo.dev/docs/crafting-your-repository/configuring-tasks)
or [Nx inputs](https://nx.dev/docs/reference/inputs).
