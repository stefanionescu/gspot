# ![gspot](docs/public/banner.svg)

gspot is a command-line tool that lints AI-generated code and installs rules for AI coding agents.

gspot detects the languages, frameworks, databases, and platforms in your project. It installs the tools and saves
your settings in `gspot.toml`. Git hooks check your changes before you commit or push.

## Try gspot

If the project already contains `gspot.toml`, [set up your clone](https://generativespotting.com/docs/install/#set-up-a-clone).

Only scan a project you trust. Install its dependencies and commit the lockfile. Run the scan from the Git root.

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

Review the generated files and commit them. Follow the [Quickstart](https://generativespotting.com/docs/quickstart/)
to run your first checks or [give a coding agent the setup instructions](https://generativespotting.com/docs/quickstart/#agent-setup).

## Documentation

- [Quickstart](https://generativespotting.com/docs/quickstart/)
- [Import linter settings](https://generativespotting.com/docs/migrate/)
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
