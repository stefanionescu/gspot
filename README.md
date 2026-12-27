# ![gspot](docs/public/banner.svg)

gspot is a command-line tool that lints AI-generated code and installs rules for AI coding agents.

gspot detects languages, frameworks, and platforms. It installs the tools and writes their settings from `gspot.toml`.
Git hooks check changes before you commit and push.

## Try gspot

Choose a project you trust. Install its dependencies and commit the lockfile. Run a scan from the Git root.

```shell
npx @gspothq/cli scan
```

The scan runs on a copy of the committed and staged files. It downloads tools and can load project configs.
Review the findings and the list of files that setup replaces.

## Set up a project

Check the [requirements](https://generativespotting.com/docs/install/). Commit your work first.
Setup deletes the tool configs it replaces. For a project that uses npm, run these commands.

```shell
npm install --save-dev --save-exact @gspothq/cli
npm exec --no -- gspot init
```

Review the generated files and commit them. For a project that already has `gspot.toml`,
[set up your clone](https://generativespotting.com/docs/install/#set-up-a-clone).

## Documentation

- [Quickstart](https://generativespotting.com/docs/quickstart/)
- [Migrate existing linters](https://generativespotting.com/docs/migrate/)
- [Run checks](https://generativespotting.com/docs/run-checks/)
- [Commands](https://generativespotting.com/docs/reference/commands/)
- [Settings](https://generativespotting.com/docs/reference/gspot-toml/)
- [Checks](https://generativespotting.com/docs/reference/checks/)
- [ESLint plugin](https://generativespotting.com/docs/reference/eslint-plugin/)

## Contribute

Run `mise install`, `mise run setup` and `mise exec -- gspot install` in a new clone.

| Command                     | Purpose                                         |
| --------------------------- | ----------------------------------------------- |
| `mise run test unit`        | Run unit tests without network access           |
| `mise run test integration` | Test the installed tools and their output       |
| `mise run test e2e`         | Install the packed packages in fresh projects   |
| `mise run docs:serve`       | Preview the docs site locally                   |
| `mise run docs:audit`       | Build the site and check its pages in a browser |

[Report an issue](https://github.com/stefanionescu/gspot/issues).

## License

[Apache-2.0](LICENSE.md). The site uses Simple Icons under CC0-1.0.
[Schibsted Grotesk](docs/public/licenses/schibsted-grotesk.txt) and
[Spline Sans Mono](docs/public/licenses/spline-sans-mono.txt) use the Open Font License.
