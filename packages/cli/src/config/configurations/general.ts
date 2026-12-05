import { LOCKFILES } from '#cli/config/parsers/projects.ts';
import type { RuleExplanation, RuleExplanations } from '#cli/types/tools.ts';

// agents checks
export const NESTED_AGENTS_MESSAGE = 'Move these rules into the AGENTS.md at the root of the repository.';
export const NESTED_AGENTS_RULE = 'nested-agents-file';

// commits checks
export const COMMIT_FIELD_END = '\0';
export const COMMIT_RECORD_END = '\0\n';
export const COMMIT_SCISSORS = /^. -{24} >8 -{24}\r?$/mu;
export const GIT_COMMIT_MESSAGE_ARGUMENTS = [
    'log',
    '--stdin',
    '--no-walk=unsorted',
    '--no-show-signature',
    '--format=%H%x00%B%x00',
] as const;
export const MESSAGE_FILE = 'message.txt';
export const MESSAGE_REFERENCES = [
    {
        rule: 'session-link',
        pattern: /(?:^Claude-Session:)|claude\.ai\/code\/session_|chatgpt\.com\/(?:c|share)\//iu,
        message: 'links to an AI session. Remove the link: a reader cannot open the chat, and the link shares it.',
    },
    {
        rule: 'finding-id',
        pattern: /\b[A-Z]+\d+-[A-Z]+-\d+\b/u,
        message: 'names a finding ID that a reader of the repository cannot look up. Describe the change itself.',
    },
    {
        rule: 'plan-step',
        pattern: /\b(?:steps? \d+\.\d+|stages? \d{2,})\b/iu,
        message: 'names a step of a plan that a reader of the repository cannot look up. Describe the change itself.',
    },
    {
        rule: 'home-path',
        pattern: /(?:\/Users\/|\/home\/|[A-Za-z]:\\Users\\)[\w.-]+/u,
        message: 'names a home folder. Write a path that every reader has.',
    },
    {
        rule: 'issue-footer',
        pattern: /^(?:Refs|Closes):(?!.*#\d)/u,
        message: 'has a Refs: or Closes: footer without an issue number. Write it as `Refs: #123`, or remove it.',
    },
    {
        rule: 'ci-skip',
        pattern: /\[(?:skip ci|ci skip|no ci|skip actions|actions skip)\]|^skip-checks: ?true/imu,
        message: 'stops CI. Remove the marker: every commit runs the checks.',
    },
] as const;
export const REFERENCE_EXPLANATIONS = {
    'session-link': {
        description: 'No line of the commit message links to an AI chat session.',
        why: 'Nobody else can open the chat, and the link exposes it to every reader of the history.',
        fix: 'Remove the link, and describe the change in the message itself.',
        example: 'A `Claude-Session:` trailer reports `session-link`.',
    },
    'finding-id': {
        description: 'No line names a finding ID, such as `AB12-SEC-3`.',
        why: 'The ID points into a report that readers of the repository do not have.',
        fix: 'Replace the ID with a description of the change.',
        example: '`fix: close AB12-SEC-3` reports `finding-id`; `fix: escape the search query` does not.',
    },
    'plan-step': {
        description: 'No line names a step of a plan, such as `step 2.1`.',
        why: 'The plan stays outside the repository, so the step means nothing to a reader.',
        fix: 'Replace the step with a description of the change.',
        example: '`feat: finish step 2.1` reports `plan-step`.',
    },
    'home-path': {
        description: 'No line names a path inside a home folder, such as `/home/<name>/`.',
        why: 'The path exists on one machine only, and it shows a user name.',
        fix: 'Write the path from the repository root.',
        example: 'A path that starts with `/home/` and a user name reports `home-path`; `src/main.ts` does not.',
    },
    'issue-footer': {
        description: 'A `Refs:` or `Closes:` footer names an issue number.',
        why: 'A footer without a number links to nothing.',
        fix: 'Add the issue number, such as `Closes: #42`, or delete the footer.',
        example: '`Refs: the login bug` reports `issue-footer`; `Refs: #123` does not.',
    },
    'ci-skip': {
        description: 'No line holds a marker that stops CI, such as `[skip ci]`.',
        why: 'The commit then lands without the checks that CI runs.',
        fix: 'Delete the marker, so that CI runs on the commit.',
        example: '`docs: fix a typo [skip ci]` reports `ci-skip`.',
    },
} as const satisfies Readonly<Record<(typeof MESSAGE_REFERENCES)[number]['rule'], RuleExplanation>>;

// commits generated config
export const COMMITLINT_ERROR_SEVERITY = 2;
export const COMMITLINT_PARSER_PRESET = {
    parserOpts: {
        headerPattern: String.raw`^(\w*)(?:\((.*)\))?!?: (.*)$`,
        breakingHeaderPattern: String.raw`^(\w*)(?:\((.*)\))?!: (.*)$`,
        headerCorrespondence: ['type', 'scope', 'subject'],
    },
} as const;

// format generated config
export const EDITORCONFIG_FIXED_SECTIONS = {
    // eslint-disable-next-line unicorn/text-encoding-identifier-case -- reason: EditorConfig defines this charset value as utf-8.
    '*': { charset: 'utf-8', end_of_line: 'lf', insert_final_newline: true, trim_trailing_whitespace: true },
    '*.md': { trim_trailing_whitespace: false },
    Makefile: { indent_style: 'tab' },
} as const;
export const EDITORCONFIG_ROOT_LINE = 'root = true\n\n';
export const PRETTIER_CHECK = 'format/prettier';
export const PRETTIER_MARKDOWN_OVERRIDE = {
    files: ['*.md', '*.mdx'],
    options: { embeddedLanguageFormatting: 'off' },
} as const;
// shfmt reads these keys, and no other tool does. They sit under [*] because shell scripts may have no extension.
export const SHFMT_EDITORCONFIG_OPTIONS = { switch_case_indent: true, simplify: true } as const;
export const UNREPRESENTABLE_SELECTOR = /[\r\n]|[!+?*@]\(/u;

// licenses checks
export const ANY_VERSION = '*';
export const EMPTY_SCAN_MESSAGE =
    'The license scan found no packages. Install the selected project dependencies before scanning.';
export const LICENSE_RULES = {
    unusedRecord: 'unused-record',
    disallowedLicense: 'disallowed-license',
    unmatchedIgnore: 'unmatched-ignore',
} as const;
export const LICENSE_EXPLANATIONS = {
    [LICENSE_RULES.disallowedLicense]: {
        description: 'Each locked package reports a license that `licenses.allowed` lists.',
        why: 'A license outside the list can bind the project to terms that the team did not accept.',
        fix: 'Replace the package, allow its license, or accept the package in a `[[licenses.allowed_package]]` record.',
        example: 'A package under `AGPL-3.0` while `licenses.allowed` lists `MIT` reports `disallowed-license`.',
    },
    [LICENSE_RULES.unusedRecord]: {
        description: 'Each `[[licenses.allowed_package]]` record matches a locked package.',
        why: 'A record that matches nothing stays in `gspot.toml` after its package is gone.',
        fix: 'Delete the record, or fix the package name or version range that it gives.',
        example: 'A record for `left-pad` after the lockfile drops `left-pad` reports `unused-record`.',
    },
    [LICENSE_RULES.unmatchedIgnore]: {
        description: 'Each `[[ignore]]` record for `licenses/allowed` names a lockfile or `gspot.toml` in its `paths`.',
        why: 'The check reports each package in its lockfile, so an ignore for another file ignores nothing and still reads as an accepted license.',
        fix: 'Name the lockfile in `paths`, or delete the record and accept each package in a `[[licenses.allowed_package]]` record.',
        example:
            'An ignore for `licenses/allowed` with `paths = ["pyproject.toml"]` beside a `uv.lock` reports `unmatched-ignore`.',
    },
} as const satisfies RuleExplanations;
export const OSV_FINDINGS_CODE = 1;
export const OSV_LICENSES_FLAG = '--licenses';
export const OSV_LICENSE_COMMAND = [
    'osv-scanner',
    'scan',
    'source',
    '--format',
    'json',
    '--all-packages',
    '--allow-no-lockfiles',
] as const;
export const OSV_LOCKFILE_FLAG = '--lockfile=:';
export const OSV_PYTHON_ECOSYSTEM = 'PyPI';

// repository checks
export const ABSOLUTE_LINK_HELP = 'Use a relative link target inside the repository.';
export const OUTWARD_LINK_HELP = 'Replace the link with the file or folder it points to, or delete it.';
export const REPOSITORY_RULES = {
    pathEncoding: 'path-encoding',
    absoluteLink: 'absolute-link',
    outwardLink: 'outward-link',
    conflictMarker: 'conflict-marker',
    encoding: 'encoding',
    size: 'size',
    trackedFile: 'tracked-file',
} as const;
export const ENCODING_EXPLANATIONS = {
    [REPOSITORY_RULES.encoding]: {
        description: 'Each tracked text file is UTF-8.',
        why: 'A tool that reads UTF-8 garbles or rejects text in another encoding.',
        fix: 'Save the reported file as UTF-8.',
        example: 'A `README.md` saved as UTF-16 reports `encoding`.',
    },
    [REPOSITORY_RULES.pathEncoding]: {
        description: 'Each tracked path is UTF-8.',
        why: 'Another system or tool cannot read a path in another encoding.',
        fix: 'Give the file a name that is valid UTF-8, such as a name in plain ASCII.',
        example: 'A file name in Latin-1 bytes reports `path-encoding`.',
    },
} as const satisfies RuleExplanations;
export const LOCAL_FILE_EXPLANATIONS = {
    [REPOSITORY_RULES.trackedFile]: {
        description: 'Git tracks no file that a selected configuration declares local, such as `.env`.',
        why: 'A local file holds the settings or secrets of one machine, and a commit shares them.',
        fix: 'Add the reported file or folder to .gitignore and remove it from the index with `git rm --cached`.',
        example: '`.env` in the index reports `tracked-file`; `.env.example` does not.',
    },
    [REPOSITORY_RULES.absoluteLink]: {
        description: 'Each symbolic link has a relative target.',
        why: 'An absolute target exists only on the machine that made the link.',
        fix: ABSOLUTE_LINK_HELP,
        example: 'A link `config` to `/opt/app/config` reports `absolute-link`.',
    },
    [REPOSITORY_RULES.outwardLink]: {
        description: 'Each symbolic link points inside the repository.',
        why: 'A target outside the repository is missing in every other clone.',
        fix: OUTWARD_LINK_HELP,
        example: 'A link `shared` to `../../other-repository/shared` reports `outward-link`.',
    },
} as const satisfies RuleExplanations;

// security checks
export const SEMGREP_TOOL = 'semgrep';

// spelling generated config
export const ENGLISH_LOCALE_GLOBS = ['en', 'en[-_]*'] as const;
export const EXTEND_EXCLUDE_LINE = 'extend-exclude = [';
export const LOCKFILE_EXTENSION = '.lock';
export const LOCKFILE_GLOB = '*.lock';
export const MESSAGE_FILES_TITLE = 'Message files of other languages than English';
export const TYPOS_CHECK = 'spelling/typos';
export const TYPOS_FORMAT_GLOBS = ['*.pbxproj', '*.xcstrings', '*.svg', '*.min.js', '*.min.css'] as const;
export const TYPOS_IGNORE_PATTERNS = [
    String.raw`\b[0-9a-f]{7,40}\b`,
    String.raw`\b[A-Za-z0-9+/]{40,}={0,2}\b`,
] as const;
export const TYPOS_LOCKFILE_GLOBS = [LOCKFILE_GLOB, ...LOCKFILES.map(({ file }) => file)];

// swift type nodes
export const TYPE_NODES = ['class_declaration', 'protocol_declaration', 'typealias_declaration'] as const;
