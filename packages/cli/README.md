# ![gspot](../../docs/public/banner.svg)

gspot is a command-line tool that lints AI-generated code and installs rules for AI coding agents.

It finds the languages and frameworks in your repository and turns on linters, formatters, and type checkers for them.
gspot pins each tool that it installs, so every machine runs the same version. Git hooks run these checks before each
commit and each push, and stop on a problem. For coding agents, gspot writes `AGENTS.md` and rule files that say how to
write code that passes the checks.

## Try it

Install your project's dependencies and commit your lockfile, then run this in the root folder of your Git repository:

```shell
npx @gspothq/cli scan
```

The scan works on a copy of your files and skips your tests, your build, and other checks that run your code. It still
loads your Prettier config and runs your installed ESLint, Stylelint, and TypeScript, so run it only on code that you
trust.

## Set up

You need Git, Node.js, and npm, pnpm, or Bun, as well as mise or each tool that it installs, because a missing tool stops
every commit. A `packageManager` field in `package.json` needs mise, because gspot runs that version through it. Node.js
22 comes with an npm that is too old, so run `npm install --global npm@latest`.
[Install](https://generativespotting.com/docs/install/) lists the versions, and the commands for npm, pnpm, Yarn, and a
repository without a `package.json`.

`gspot init` deletes the tool config files that gspot replaces, such as `.eslintrc.json`, and it runs only when Git holds
each of them unchanged, so commit your work first. Then run these commands in the root folder of your repository:

```shell
bun add --dev --exact @gspothq/cli
bun x --no-install gspot init
```

`gspot init` prints what it will change, writes `gspot.toml`, the tool configs, the agent rules, and the Git hooks, then
installs the tools and turns on the hooks. gspot starts at level `basic`, which checks for bugs, security problems, code
style, broken docs and config, formatting, and a reason on each suppression. For stricter rules, add `--level all` to the
init command.

Commit the setup files, then fix each file as you touch it. In an existing repository, a commit fails on the old findings
of the files that it touches, the setup commit included. The first push fails until the checks that read the whole
project pass, and `dependencies/osv-scanner` also runs, because the setup commit changes the lockfile. Some findings are
a matter of taste, so `gspot ignore` takes the rule and a reason.
[Clean up the first findings](https://generativespotting.com/docs/quickstart/#clean-up-the-first-findings) shows both.

CI stays off: call gspot from your own pipeline, as [CI](https://generativespotting.com/docs/ci/) shows, or run
`gspot set ci.enabled true` to let gspot write one. Each new clone needs its dependencies installed, then
`gspot install`. To let a coding agent do the setup, give it the prompt from the
[Quickstart](https://generativespotting.com/docs/quickstart/).

## Documentation

- [Run checks](https://generativespotting.com/docs/run-checks/): read a finding, explain it, and fix it.
- [Change settings](https://generativespotting.com/docs/gspot-toml/)
- [All checks](https://generativespotting.com/docs/reference/checks/): what each check finds, and how to fix its findings.
- [Commands](https://generativespotting.com/docs/reference/commands/)
- [ESLint plugin](https://generativespotting.com/docs/reference/eslint-plugin/): rules that also work in ESLint without gspot.

## Contribute

[Report an issue](https://github.com/stefanionescu/gspot/issues), or [run the tests](https://github.com/stefanionescu/gspot/blob/main/tests/README.md).

## License

[Apache-2.0](https://github.com/stefanionescu/gspot/blob/main/LICENSE.md)
