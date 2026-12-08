// changelog pages
// `{version}` stands for the version of the release. The link to the notes of a release names the version in text
// that only screen readers and agents read.
export const CHANGELOG_PAGES = {
    title: 'Changelog',
    pageTitle: 'Changelog · gspot',
    description: 'Every gspot release, with its notes.',
    notes: 'Read the notes',
    notesVersion: 'of gspot {version}',
    back: 'Changelog',
    entryTitle: 'gspot {version} · Changelog',
    coverLabel: 'gspot {version}',
    searchTitle: 'gspot {version}',
    unreleased: 'Unreleased',
} as const;

// changelog source
// Inline code may break after a slash, and a long name after a dot inside it.
export const AFTER_DOT = /(?<=\.)(?=[^.])/u;
export const AFTER_SLASH = /(?<=\/)/u;
export const CHANGELOG_LOADER_NAME = 'gspot-changelog';
// A piece of inline code this long or shorter keeps to one line, which fits a phone.
export const CODE_SEGMENT_LIMIT = 32;
// Inline code of the rendered notes holds no markup, while a code block holds the spans of its highlight.
export const CODE_SPAN = /<code>(?<code>[^<]*)<\/code>/gu;
export const COMMIT_HASH = /\b[\da-f]{7,40}\b/gu;
// The notes cite commits by hash, in parentheses at the end of an entry.
export const COMMIT_LIST = /\((?:[\da-f]{7,40},\s+)*[\da-f]{7,40}\)/gu;
export const HTML_ENTITY = /&[#\w]+;/gu;
// The notes start below the H1 of the version, so each of their headings moves up one level.
export const NOTES_HEADING = /^#(?<level>#{2,5}) /gmu;
// A table of the notes scrolls inside its own box when it is wider than the column.
export const NOTES_TABLE = /<table>[\s\S]*?<\/table>/gu;
// Each release opens with a heading that holds its version alone.
export const RELEASE_HEADING = /^## (?<version>\d+\.\d+\.\d+)[ \t]*$/gmu;
// A sentence ends at a stop and a space. The next sentence can start with a lowercase name, such as gspot.
export const SENTENCE_END = /(?<=[.!?])\s+/u;
export const SUMMARY_SENTENCES = 2;
export const TAG_PREFIX = 'v';

// release titles
// The changelog index names each release with one of these titles. A release without a title fails the build.
export const RELEASE_TITLES: Readonly<Record<string, string>> = {
    '0.4.9': 'A new site, docs under /docs/, and ignores of one SQL function',
    '0.4.8': 'Secret ignores, import rules for tests, and Postgres layout',
    '0.4.7': 'Fewer SQLFluff false positives and a PL/pgSQL keyword check',
    '0.4.6': 'Checks for Postgres functions',
    '0.4.5': 'No README per scope, and a rule for faster CI',
    '0.4.4': 'Imports sorted by line length again',
    '0.4.3': 'Fixes from a run on 19 repositories',
    '0.4.2': 'More security checks, and Semgrep rules for Python frameworks',
    '0.4.1': 'Tools install only when a check needs them',
    '0.4.0': 'Baselines and stage flags are gone',
    '0.3.9': 'gspot install writes every generated file',
    '0.3.8': 'gspot scan tries gspot on a copy',
    '0.3.7': 'One lint job per system in the generated workflow',
    '0.3.6': 'New names for checks, rules, and settings',
    '0.3.5': 'Vale skips fenced code again',
    '0.3.4': 'Four false positives removed',
    '0.3.3': 'Import rules for Python and Swift',
    '0.3.2': 'Swift tests join the swift configuration',
    '0.3.1': 'Package installs stay as the project sets them',
    '0.3.0': 'One folder per configuration',
    '0.2.2': 'Upgrade fixes, and no more CLAUDE.md',
    '0.2.1': 'An install fix for the ESLint plugin',
    '0.2.0': 'A 7-day hold on new releases',
    '0.1.1': 'The first release',
};
