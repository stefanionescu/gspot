---
title: Agent rules
description: "gspot gives coding agents rules for the tasks and files they work on."
---

Agents start with `AGENTS.md`, which lists the rule files in `.gspot/rules/`. An agent can also use [llms.txt](/llms.txt) to find the Markdown version of a guide.

If you want an agent to install gspot, start with the [Quickstart prompts](/docs/quickstart/#agent-setup).

## How gspot selects rules

`gspot install` updates the list between two markers in `AGENTS.md`. Each entry specifies when to
read a rule file. For example, a TypeScript project can include this entry.

```markdown
<!-- >>> gspot managed >>> -->

- `.gspot/rules/TYPESCRIPT.md`: when you change TypeScript code.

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

## Agent support

[Codex](https://developers.openai.com/codex/guides/agents-md),
[Cursor](https://cursor.com/docs/context/rules), and
[GitHub Copilot](https://docs.github.com/en/copilot/customizing-copilot/adding-repository-custom-instructions-for-github-copilot)
support instructions in `AGENTS.md`. Check your agent's documentation to see which folders it reads.

If you use [Claude Code](https://code.claude.com/docs/en/memory) with a `CLAUDE.md` file,
add this line to import the same instructions.

```markdown title="CLAUDE.md"
@AGENTS.md
```

## Exclude specific rules

`rule_files.exclude` replaces the full list of paths to leave out. gspot removes those files and their entries.
Keep any earlier exclusions you still need.

```shell
gspot set rule_files.exclude .gspot/rules/PLANNING.md .gspot/rules/TASKS.md
```

Use `gspot unset rule_files.exclude` to restore the default selection.

## Disable agent rules

Run `gspot set rule_files.enabled false`. gspot removes the rule files and the managed block.
If the block was the whole file, it removes `AGENTS.md` too. Use `gspot unset rule_files.enabled` to restore the rules.

Excluding rules or turning them off [needs a reason](/docs/gspot-toml/#changes-that-need-a-reason).
Review `gspot check --only gspot/weakenings` before pushing.
