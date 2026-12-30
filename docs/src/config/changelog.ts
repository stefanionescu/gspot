// changelog pages
// `{version}` stands for the version of the release. The link to the notes of a release names the version in text
// that only screen readers and agents read.
export const CHANGELOG_PAGES = {
    title: 'Release notes',
    description: 'Find what changed in each version and what to do when you upgrade.',
    notes: 'Read release notes',
    notesVersion: 'for gspot {version}',
    back: 'Release notes',
    entryTitle: 'Release notes for {version}',
    coverLabel: 'gspot {version}',
    searchTitle: 'gspot {version}',
    unreleased: 'Unreleased',
} as const;

// changelog source
export const CHANGELOG_LOADER_NAME = 'gspot-changelog';
export const COMMIT_HASH = /\b[\da-f]{7,40}\b/gu;
// The notes cite commits by hash, in parentheses at the end of an entry.
export const COMMIT_LIST = /\((?:[\da-f]{7,40},\s+)*[\da-f]{7,40}\)/gu;
// The notes start below the H1 of the version, so each of their headings moves up one level.
export const NOTES_HEADING = /^#(?<level>#{2,5}) /gmu;
// Each release opens with a heading that holds its version alone.
export const RELEASE_HEADING = /^## (?<version>\d+\.\d+\.\d+)[ \t]*$/gmu;
// A sentence ends at a stop and a space. The next sentence can start with a lowercase name, such as gspot.
export const SENTENCE_END = /(?<=[.!?])\s+/u;
export const SUMMARY_SENTENCES = 2;
export const TAG_PREFIX = 'v';

// release tables
// These releases have several comparison tables under one heading. Keep their names in the order of the notes.
export const RELEASE_TABLE_NAMES = new Map([
    ['0.2.0', ['Renamed settings', 'Renamed checks']],
    ['0.3.6', ['Renamed checks', 'Renamed lint rules']],
    ['0.4.3', ['Renamed checks', 'Replacements for removed rules']],
]);

// release titles
// The changelog index names each release with one of these titles. A release without a title fails the build.
export const RELEASE_TITLES: Readonly<Record<string, string>> = {
    '0.4.9': 'Use the new docs and set up gspot with an agent',
    '0.4.8': 'Limit secret exceptions and check imports in tests',
    '0.4.7': 'Check PL/pgSQL keywords and reduce SQLFluff errors',
    '0.4.6': 'Check PostgreSQL functions in migrations',
    '0.4.5': 'Keep a shared README and review CI performance',
    '0.4.4': 'Sort imports by line length',
    '0.4.3': 'Split data file checks by format',
    '0.4.2': 'Check Compose files and Python frameworks',
    '0.4.1': 'Install tools only when checks need them',
    '0.4.0': 'Replace baselines and stage flags',
    '0.3.9': 'Regenerate files with gspot install',
    '0.3.8': 'Scan a copy of your project',
    '0.3.7': 'Run a lint job for each operating system',
    '0.3.6': 'Update check names, settings and JSON fields',
    '0.3.5': 'Keep fenced code out of Vale checks',
    '0.3.4': 'Fix false positives in links, prose and config files',
    '0.3.3': 'Restrict imports in Python and Swift',
    '0.3.2': 'Run Swift tests with the Swift configuration',
    '0.3.1': 'Keep package installation settings unchanged',
    '0.3.0': 'Group generated files by configuration',
    '0.2.2': 'Use AGENTS.md for coding instructions',
    '0.2.1': 'Install the ESLint plugin during the release hold',
    '0.2.0': 'Wait seven days before installing new releases',
    '0.1.1': 'Install the CLI and ESLint plugin',
};
// The titles follow CHANGELOG.md, newest first. The package version can be ahead of the release notes.
function getSiteVersion(): string {
    const [version] = Object.keys(RELEASE_TITLES);
    if (version === undefined) throw new Error('Add the first release title before building the site.');
    return version;
}

export const SITE_VERSION = getSiteVersion();

// SQL dependency checks
export const DEVELOPMENT_GUIDES = new Set([
    'docs/postgres',
    'docs/supabase',
    'docs/reference/checks/index',
    'docs/reference/configurations/postgres',
    'docs/reference/configurations/supabase',
    'docs/reference/gspot-toml/index',
]);
const SQL_DEPENDENCIES_VERSION = '0.5.0';
export const DEVELOPMENT_NOTICE = Object.hasOwn(RELEASE_TITLES, SQL_DEPENDENCIES_VERSION)
    ? ''
    : `SQL dependency checks require gspot ${SQL_DEPENDENCIES_VERSION}, which is still in development. The latest release is ${SITE_VERSION}.`;
