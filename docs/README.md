# Documentation site

## Setup

`mise run setup` installs the packages and writes the site types. `mise run docs:serve` serves the Astro Starlight site
and rebuilds a page when you save a file, and `mise run docs:build` builds it into `docs/dist`.

Write guides in `src/content/docs/docs/`, which the site serves under `/docs/`. The code in `src/reference/` builds the
command, configuration, check, settings, and ESLint plugin reference pages from the implementation, and
`src/config/site.ts` holds the sidebar.

## Deployment

Run `mise run docs:deploy` to build and deploy the site to the `gspot` Worker at `generativespotting.com`, with
your Wrangler login. No workflow deploys the site.

## Asset licenses

Keep the required notices with every distributed copy of the assets.

- Stack and tool logos come from the `simple-icons` package under CC0-1.0. The owners hold the trademarks for these
  names and logos.
- The site self-hosts Schibsted Grotesk and Spline Sans Mono from pinned Fontsource packages, under the Open Font
  License: [Schibsted Grotesk license](public/licenses/schibsted-grotesk.txt) and
  [Spline Sans Mono license](public/licenses/spline-sans-mono.txt).
