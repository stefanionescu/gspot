---
title: Git hooks
description: "See which changes each Git hook checks and reproduce a failure without committing or pushing."
---

Git runs different checks when you commit, write a message, and push.

`gspot init` enables the hooks. In a new clone, run `gspot install`.
Review [what the hooks can run](/docs/concepts/#trust) before using them on unfamiliar code.

| Hook         | Input                                                          | Local check                                                                         |
| ------------ | -------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `pre-commit` | The staged files                                               | `gspot check --staged --only commit`                                                |
| `commit-msg` | The commit message file                                        | `gspot check --hook commit-msg -- .git/COMMIT_EDITMSG`                              |
| `pre-push`   | The remote and old and new revisions for each pushed reference | `gspot check --only push --base origin/main` to preview changes since `origin/main` |

A failed check stops the commit or push. A staged change can cause findings in other files.
[Clean up the first findings](/docs/quickstart/#clean-up-the-first-findings) explains how to handle those errors.

The push hook checks the latest commit of each branch you push. At level `all`,
`commits/commitlint-pushed` also checks the intervening messages. [Test checks](/docs/testing/#what-starts-the-tests)
can run a whole suite when one file changes.

## Test a hook

Run the command in the table with your own message file or base revision. Git supplies the exact push input
on standard input. To repeat a failed check, copy the report's `rerun:` line. It names the base for that push.

If a hook cannot start gspot, check [the Git client's program path](/docs/troubleshooting/#a-hook-cannot-find-nodejs-yarn-or-mise).
Your terminal and Git client can use different Node.js versions.

### Check a committed settings change

A local run compares `gspot.toml` with `HEAD`. Once you commit, the two copies can match and
`gspot/weakenings` skips the comparison. To check the last commit against its parent, run this command.

```shell
gspot check --only gspot/weakenings --base HEAD^ --verbose
```

For several commits, replace `HEAD^` with the revision just before your changes. The pre-push hook
uses the old and new tips that Git supplies for each ref.

## Turn hooks on or off

To enable the hooks, run `gspot set hooks.enabled true` and `gspot install`.
To disable them, run `gspot set hooks.enabled false`. The `hooks` rule of `gspot/weakenings` reports this change.
[Record the reason](/docs/gspot-toml/#changes-that-need-a-reason) before pushing.
Review the change to `core.hooksPath` with `git config --get core.hooksPath`.

## Existing hook managers

If Husky, Lefthook, pre-commit, `simple-git-hooks` or your own hooks already run, keep that setup.
`gspot install` prints the commands to add. For a hooks folder or `simple-git-hooks`, put each line in the matching hook.

```shell
# pre-commit
.gspot/hooks/pre-commit "$@"
# pre-push
.gspot/hooks/pre-push "$@"
# commit-msg
.gspot/hooks/commit-msg "$@"
```

In `lefthook.yml`, enable `use_stdin` so the push hook receives the revisions from Git.

```yaml
pre-commit:
  commands:
    gspot:
      run: .gspot/hooks/pre-commit
pre-push:
  commands:
    gspot:
      run: .gspot/hooks/pre-push {0}
      use_stdin: true
commit-msg:
  commands:
    gspot:
      run: .gspot/hooks/commit-msg {1}
```

pre-commit passes no push input to any hook, so the push checks run from `.git/hooks/pre-push`. Add this to the `repos`
list in `.pre-commit-config.yaml`.

```yaml
- repo: local
  hooks:
    - id: gspot-pre-commit
      name: gspot pre-commit
      entry: .gspot/hooks/pre-commit
      language: system
      always_run: true
      pass_filenames: false
      stages: [pre-commit]
    - id: gspot-commit-msg
      name: gspot commit-msg
      entry: .gspot/hooks/commit-msg
      language: system
      always_run: true
      stages: [commit-msg]
```

Install the hooks in each clone. If `.git/hooks/pre-push` already exists, add the gspot line to it instead of replacing it.

```shell
pre-commit install --hook-type pre-commit --hook-type commit-msg
printf '#!/bin/sh\n.gspot/hooks/pre-push "$@"\n' > .git/hooks/pre-push
chmod +x .git/hooks/pre-push
```

## Large files

When a tracked file has the Git attribute `filter=lfs`, gspot writes the `pre-push`, `post-checkout`, `post-commit`, and
`post-merge` hooks that Git Large File Storage (LFS) needs, so LFS needs no other hook manager. A `filter=lfs` pattern
that matches no tracked file adds none of them. The `pre-push` hook runs the gspot checks before `git lfs pre-push`, so
a push that the checks stop uploads no LFS file. If `git-lfs` is not on `PATH`, the hook exits with code 2 before any
check runs, and asks you to install it.
