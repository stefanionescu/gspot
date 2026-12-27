---
title: Compare gspot with other tools
description: "Compare who installs the tools, where the rules live and how to run the checks in Git and CI."
---

Start with the tools that already run in your project.

Compare who installs each linter, where you keep its rules, and how your Git hooks and CI jobs run it.

| Tool                                                                                                                 | Installation and settings                                                                                                                                       | Git hooks and CI                                                                                      |
| -------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| gspot                                                                                                                | `gspot install` installs pinned tools and writes configs from [`gspot.toml`](/docs/gspot-toml/).                                                                | Use the [generated hooks](/docs/hooks/) and [your own pipeline or a generated workflow](/docs/ci/).   |
| [Husky](https://typicode.github.io/husky/how-to.html) with [lint-staged](https://github.com/lint-staged/lint-staged) | Install the linters in the project. Map file patterns to commands in lint-staged.                                                                               | Husky starts the hook. lint-staged selects staged files. Run your lint commands in CI.                |
| [Lefthook](https://lefthook.dev/configuration/Hook/)                                                                 | Install the tools you call and list their commands in `lefthook.yml`.                                                                                           | Choose commands per hook. Your CI job can run those commands separately.                              |
| [pre-commit](https://pre-commit.com/)                                                                                | Specify hooks and revisions in `.pre-commit-config.yaml`. The framework installs environments for the hooks that need them.                                     | Use `pre-commit install` locally and `pre-commit run --all-files` in CI.                              |
| [MegaLinter](https://megalinter.io/latest/)                                                                          | The Docker image includes the linters. The [runner](https://megalinter.io/latest/mega-linter-runner/) can generate project settings.                            | Run the image locally or use the runner to generate a CI workflow.                                    |
| [Trunk Code Quality](https://docs.trunk.io/code-quality/overview)                                                    | Trunk installs tools and runtimes. Set the versions in [`.trunk/trunk.yaml`](https://docs.trunk.io/code-quality/overview/cli/getting-started/configuration.md). | Run `trunk check` locally or use the [Trunk GitHub Action](https://github.com/trunk-io/trunk-action). |

## Keep an existing hook manager

If Husky, Lefthook or pre-commit already starts your hooks, [call gspot from those hooks](/docs/hooks/#existing-hook-managers).
Check the list of commands before you add gspot. Running the same linter twice can produce two reports for one problem.

## Move existing settings

Run a [scan](/docs/quickstart/#try-gspot-on-a-copy) to see which settings carry over and which files setup replaces.
Use the [migration guide](/docs/migrate/) to review the remaining commands in scripts and CI.
