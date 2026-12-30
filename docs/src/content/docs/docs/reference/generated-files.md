---
title: Generated files
description: "gspot writes settings and hooks for the whole team. Each clone has its own copy of the tools."
---

Commit the settings and hooks so other developers can run `gspot install` to reproduce your setup. Keep installed tools out of Git.

```mermaid
flowchart LR
    accTitle: Where gspot puts files
    accDescr: Commit settings and hooks. Each clone has its own tool installs. Projects on the same computer share caches.
    init["gspot init"] --> tracked["Commit to Git"]
    tracked --> settings["Settings and hooks"]
    init --> clone["Keep in this clone"]
    clone --> installed["Installed tools"]
    init --> machine["Share across projects"]
    machine --> caches["Caches"]
```

## Files to commit

Review `git status --short` and `git diff` after setup or an upgrade. Commit these files together when they change.

| Path                                                    | Purpose                                                                                |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `gspot.toml`                                            | Your settings and exceptions                                                           |
| `.gspot/configurations/<configuration>/`                | Tool settings for one configuration                                                    |
| `outputs.json` in `.gspot/`                             | Records the generated files so gspot can detect edits before removing an obsolete file |
| `.gspot/rules/`                                         | Instructions for coding agents                                                         |
| `.gspot/hooks/`                                         | Programs that Git runs at commit and push                                              |
| Manifests and lockfiles in `.gspot/`                    | Tool packages and pinned versions                                                      |
| `eslint.config.mjs`, `ruff.toml` and similar files      | Load the config in `.gspot/` for tools and editors                                     |
| `.editorconfig` and `.prettierignore`                   | Editor settings and files that Prettier skips                                          |
| `.github/workflows/gspot.yml` or `.gitlab/ci/gspot.yml` | The generated [CI workflow](/docs/ci/#generate-a-workflow), if enabled                 |
| `AGENTS.md` and `.gitattributes`                        | Managed blocks between gspot markers                                                   |
| Shared files such as `bunfig.toml`                      | Individual settings such as `install.security.scanner`                                 |

The managed block in `.gitattributes` marks generated files for GitHub. Hooks and workflows stay visible in review.

## Do not edit generated files

Change settings with `gspot set`, `gspot add` or `gspot ignore`. These commands update the generated files.
After editing a record in `gspot.toml`, preview the differences and regenerate the files.

```shell
gspot check --only gspot/generated-files --verbose
gspot install
```

Keep a copy of any edits you still need before regenerating a file. If a local edit blocks removal of an obsolete
file, review the diff, save the work you need, and resolve the conflict before retrying.
Leave your own instructions outside the managed block in `AGENTS.md`.

## Installed tools

These folders stay local to the clone. Keep the tool manifests and lockfiles when clearing an installation.

| Folder                 | Contents                                                                 |
| ---------------------- | ------------------------------------------------------------------------ |
| `.gspot/node_modules/` | JavaScript tools and plugins                                             |
| `.gspot/.venv/`        | Python tools, separate from your project's environment                   |
| `.gspot/vale/`         | Vale packages                                                            |
| `.gspot-copies/`       | Temporary copies for scans, Git revisions and tools that can write files |

If a tool installation fails, remove only its folder and run `gspot install`.
gspot removes each temporary copy after use. Check that no run is active before deleting any leftover copy.

## Caches outside the repository

- mise stores tool versions in its data folder. Other projects can use the same tools.
- uv stores Python versions and packages in its data and cache folders.
- gspot keeps downloaded parsers and Swift build output under `gspot/` in the system cache.

An absolute `XDG_CACHE_HOME` selects the cache folder. Otherwise, look in `%LOCALAPPDATA%` on Windows,
`~/Library/Caches` on macOS or `~/.cache` on other systems.

## Free disk space

1. Run `mise prune --dry-run` to list unused tool versions. Review the list before running `mise prune`.
2. Run `uv cache prune` to remove unused packages. It keeps the Python versions.
   Use `uv python uninstall <version>` only after checking that no project needs it.
3. Removing the gspot cache clears parsers and Swift build output across projects.
   Run `gspot install` to fetch parsers again. The next Swift check rebuilds its output.

## Dependency bots

Exclude `.gspot/**` from automated dependency updates. Upgrade gspot to change the pinned tools.
