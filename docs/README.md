# Documentation site

## Setup

`mise run setup` installs the packages and writes the site types. `mise run docs:serve` serves the Astro Starlight site
and rebuilds a page when you save a file, and `mise run docs:build` builds it into `docs/dist`.

Write guides in `src/content/docs/`. The code in `src/reference/` builds the command, configuration, check, settings, and
ESLint plugin reference pages from the implementation, and `src/config/site.ts` holds the sidebar.

## Deployment

Run `mise run docs:deploy` to build and deploy the site to the `gspot` Worker at `generativespotting.com`, with
your Wrangler login. No workflow deploys the site.

## Asset licenses

Keep the required notices with every distributed copy of the assets.

- Tool logos come from Simple Icons 16.33.0 under CC0-1.0, except the marks of Gitleaks, ShellCheck, and the Open
  Source Vulnerabilities (OSV) scanner. The owners hold the trademarks for these names and logos.
- The Gitleaks logo, from `gitleaks.io`: [Gitleaks license notice](public/licenses/gitleaks.txt).
- The OSV-Scanner icon, from its repository: [OSV-Scanner license notice](public/licenses/osv-scanner.txt).
- The ShellCheck icon: [ShellCheck license notice](public/licenses/shellcheck.txt).
- The home page layout adapts the Turborepo homepage: [Turborepo license notice](public/licenses/turborepo.txt).
- The site self-hosts Schibsted Grotesk from a pinned Fontsource package, under the Open Font License:
  [Schibsted Grotesk license](public/licenses/schibsted-grotesk.txt).
