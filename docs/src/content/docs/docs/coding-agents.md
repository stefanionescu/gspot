---
title: Give agents project rules
description: "Keep your own instructions alongside the rules that gspot writes for coding agents."
---

Read `AGENTS.md` to find the rules for a task.

## The `AGENTS.md` block

`gspot install` lists the applicable rules between two markers. Each entry says when to open a file.
For example, a TypeScript project can have this entry.

```markdown
<!-- >>> gspot managed >>> -->

- `.gspot/rules/TYPESCRIPT.md` when you change TypeScript code.

<!-- <<< gspot managed <<< -->
```

The configurations, level, and files in each [scope](/docs/monorepos/#which-scope-a-file-belongs-to)
determine which rules apply. An entry that names a folder applies only there.

## Add your own rules

Write project instructions outside the markers. For example, put this rule below the closing marker.

```markdown
## Orders

When you change the order status, update the transition table in `docs/orders.md`.
```

Run `gspot install` and review the changes to `AGENTS.md` with `git diff`. Your instructions stay in place when the list changes.

## Agents that read `AGENTS.md`

[Codex](https://developers.openai.com/codex/guides/agents-md),
[Cursor](https://cursor.com/docs/context/rules), and
[GitHub Copilot](https://docs.github.com/en/copilot/customizing-copilot/adding-repository-custom-instructions-for-github-copilot)
support instructions in `AGENTS.md`. Check the agent's rules for which folders it reads.

If you use [Claude Code](https://code.claude.com/docs/en/memory) with a `CLAUDE.md` file,
add this line to import the same instructions.

```markdown title="CLAUDE.md"
@AGENTS.md
```

## Leave out some rules

`rule_files.exclude` replaces the full list of paths to leave out. gspot removes those files and their entries.
Keep any earlier exclusions you still need.

```shell
gspot set rule_files.exclude .gspot/rules/PLANNING.md .gspot/rules/TASKS.md
```

Use `gspot unset rule_files.exclude` to restore the default selection.

## Turn rules off

Run `gspot set rule_files.enabled false`. gspot removes the rule files and the managed block.
If the block was the whole file, it removes `AGENTS.md` too. Use `gspot unset rule_files.enabled` to restore the rules.

Excluding rules or turning them off [needs a reason](/docs/gspot-toml/#changes-that-need-a-reason).
Review `gspot check --only gspot/weakenings` before pushing.

## Documentation for coding agents

[setup.md](/setup.md) separates a scan from setup. [llms.txt](/llms.txt) links to the Markdown copy of each guide.
