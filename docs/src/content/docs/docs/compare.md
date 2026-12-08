---
title: gspot and other tools
description: "What gspot does next to Husky with lint-staged, Lefthook, pre-commit, MegaLinter, and Trunk, and when to use each one."
---

gspot installs and pins the linters, formatters, and type checkers of each language and framework in a repository, for
the languages that the [configuration reference](/docs/reference/configurations/) lists. It writes their configs from
`gspot.toml`, and runs them from its Git hooks and in CI. Each tool below covers a part of that job, and some of them
run beside gspot.

| Tool                   | What it runs                                        | Writes tool configs | Writes CI                  | Writes agent rules |
| ---------------------- | --------------------------------------------------- | ------------------- | -------------------------- | ------------------ |
| gspot                  | Linters, formatters, and type checkers that it pins | Yes                 | GitHub, GitLab             | Yes                |
| Husky with lint-staged | Your commands, at Git hooks                         | No                  | No                         | No                 |
| Lefthook               | Your commands, at Git hooks                         | No                  | No                         | No                 |
| pre-commit             | Hooks that it pins by `rev`, at Git hooks           | No                  | No                         | No                 |
| MegaLinter             | Over 100 linters in a Docker image                  | Ships defaults      | GitHub, GitLab, and others | No                 |
| Trunk Code Quality     | Over 100 linters that it pins                       | Ships defaults      | No                         | No                 |

## Husky with lint-staged

Husky runs a script for each Git hook, and lint-staged runs the commands that you list on the staged files. Neither one
installs a tool or writes its config, so the project adds ESLint, Prettier, or other tools and their configs itself.
Both come from npm and run any command, so they cover any language. Use them in a Node.js project that picks and
configures its own tools. gspot works with Husky: `gspot install` prints the lines that call the gspot hooks, as
[Existing hook managers](/docs/hooks/#existing-hook-managers) shows. The gspot pre-commit hook already checks the files
as you staged them, the job that lint-staged does for Husky.

## Lefthook

Lefthook runs the commands that `lefthook.yml` lists for each Git hook. It is one Go binary, which npm, Homebrew, Go,
pipx, and other package managers install. It installs no linter and writes no linter config. A beta `ai` option writes
hook settings for Claude Code, Codex, Cursor, and GitHub Copilot, and no rule files. Use Lefthook when a repository wants
one hook runner for every language and keeps its own tools. Lefthook can run the gspot hooks, as
[Existing hook managers](/docs/hooks/#existing-hook-managers) shows.

## The pre-commit framework

pre-commit installs each hook from a Git repository into an environment of its own, at the `rev` that
`.pre-commit-config.yaml` pins, and runs it at the Git hooks that you choose. Hooks come in Python, Node.js, Go, Rust,
Ruby, Docker, and other languages. In CI, `pre-commit run --all-files` runs the same hooks, and pre-commit.ci runs them
as a hosted service. pre-commit installs with pip, and writes no config for the tools that it runs. Use it when a
repository wants pinned hooks in many languages and keeps the tool configs itself. pre-commit can run the gspot commit
hooks, as [Existing hook managers](/docs/hooks/#existing-hook-managers) shows.

## MegaLinter

MegaLinter runs over 100 linters for 67 languages from one Docker image, in CI or on your machine, and the version of
the image pins them. It uses a default config for a linter when the repository has none. `mega-linter-runner --install`
writes its config and a workflow for GitHub Actions, GitLab CI, Azure, Bitbucket, Jenkins, and other systems. A local
run needs Node.js and Docker. It runs at a Git hook through the pre-commit framework, and it ships skills that let a
coding agent set it up and run it. Use it when CI checks many languages in one job and Docker is available.

## Trunk

Trunk Code Quality is a closed-source command-line tool, free to use under the terms of its license. `trunk check` installs over 100 linters at the versions
that `.trunk/trunk.yaml` pins, ships default configs, and runs at Git hooks and in CI through `trunk-io/trunk-action`.
The Trunk home page sells Merge Queue, Flaky Tests, and Dynamic CI, and `trunk.io/code-quality` redirects to it. Trunk
ended its hosted nightly and pull request checks on 2025-07-27 and kept the command-line tool, the editor extension, and the
CI integration. Use it in a repository that already runs Trunk.

## Sources

Each fact about another tool comes from its own docs, checked on 2026-12-08:

- Husky: [home page](https://typicode.github.io/husky/) and [how to](https://typicode.github.io/husky/how-to.html)
- lint-staged: [README](https://github.com/lint-staged/lint-staged)
- Lefthook: [README](https://github.com/evilmartians/lefthook), [hooks](https://lefthook.dev/configuration/Hook/), and
  [`ai`](https://lefthook.dev/configuration/ai/)
- pre-commit: [pre-commit.com](https://pre-commit.com/) and [pre-commit.ci](https://pre-commit.ci/)
- MegaLinter: [home page](https://megalinter.io/latest/), [mega-linter-runner](https://megalinter.io/latest/mega-linter-runner/),
  [Ruff defaults](https://megalinter.io/latest/descriptors/python_ruff/), and
  [coding agents](https://megalinter.io/latest/coding-agents/)
- Trunk: [home page](https://trunk.io/), [Code Quality](https://docs.trunk.io/code-quality/overview),
  [configuration](https://docs.trunk.io/code-quality/overview/cli/getting-started/configuration.md),
  [CI](https://docs.trunk.io/code-quality/overview/prevent-new-issues.md),
  [licensing](https://docs.trunk.io/code-quality/overview/licensing.md),
  [plugins](https://github.com/trunk-io/plugins), and
  [the 2025-05-09 notice](https://docs.trunk.io/changelog/2025-05-09-sunsetting-ci-analytics-and-code-quality-web-issue-browser.md)
