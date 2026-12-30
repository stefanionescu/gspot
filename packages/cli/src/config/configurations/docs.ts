import type { RuleExplanations } from '#cli/types/tools.ts';
import { RUNNER_NAMES } from '#cli/config/repository/setup.ts';

// generated config
export const LYCHEE_MDX_EXPRESSION = '%7B[^/]*%7D';
export const LYCHEE_NOTES = [
    '# This file stops lychee from reading a lychee.toml in the folder where it runs.',
    '# Allow a URL with the docs.allowed_urls setting.',
];
export const LYCHEE_REPOSITORY_LINKS = 'file://$1/';
export const LYCHEE_ROOT_LINKS = String.raw`^file://(.*)/\.gspot/root-links/`;
export const LYCHEE_ROOT_NOTE = '# A link that starts with / starts at the repository root, as on GitHub.';
export const LYCHEE_SITE_NOTE = '# A link that starts with / names a route of the site, so lychee skips it.';

// missing-paths check
export const BUN_RUN = 'bun run ';
export const CHANGELOG_FILE = /(?:^|\/)(?:CHANGELOG|HISTORY)[^/]*$/u;
export const COMMAND_FENCES = new Set(['sh', 'bash', 'console', 'shell', 'zsh', 'shellsession']);
export const DOCS_RULES = {
    versionString: 'version-string',
    missingTask: 'missing-task',
    missingPath: 'missing-path',
} as const;
export const FILE_EXTENSION = /\.[a-z0-9]+$/iu;
export const MISE_RUN = 'mise run ';
export const MISSING_PATH_EXPLANATIONS = {
    [DOCS_RULES.missingPath]: {
        description:
            'gspot checks file paths and Markdown file names in prose and shell commands. A code block title can name an example in that document.',
        why: 'A reader who follows a missing path finds nothing.',
        fix: 'Correct the path, or put example paths in a code block with a `title=` attribute.',
        example: '`Edit src/old-name.ts` after a rename to `src/name.ts` reports `missing-path`.',
    },
    [DOCS_RULES.missingTask]: {
        description: 'Each `mise run`, `npm run`, `pnpm run`, `yarn run`, or `bun run` runs a task that exists.',
        why: 'A reader who runs a missing task gets an error.',
        fix: 'Correct the task name, or add the task.',
        example: '`mise run tests` in a project whose task is `test` reports `missing-task`.',
    },
} as const satisfies RuleExplanations;
export const PATH_CHARACTERS = /^[\w./-]+$/u;
export const PATH_TOKEN_SKIPS = [/^\.\.?\/?$/u, /^\d+\/\d+$/u, /^\//u] as const;
export const RELATIVE_PATH_PREFIXES = ['./', '../'] as const;
export const REMOTE_ARGUMENTS = [
    /\bgh\s+api\s+(?:"[^"\n]*"|'[^'\n]*'|[^\s`]+)/gu,
    /\b(?:Accept|Content-Type):\s*[a-z]+\/[\w!#$&^.+-]+/giu,
] as const;
export const RUN_COMMAND = new RegExp(
    String.raw`\b(?:${RUNNER_NAMES.join('|')}) run (?:(?:-[a-z]|--[\w-]+)\s+)*[\w./][\w:/.-]*`,
    'gu',
);
export const TASK_FILE = /(?:^|\/)(?:package\.json|\.?mise(?:\.local)?\.toml)$|(?:^|\/)\.?mise(?:-tasks)?\//u;
export const TOKEN_SEPARATORS = /[\s`'"()[\],;:!?<>|]+/u;
export const TRAILING_PUNCTUATION = '.,;:';

// version-strings check
export const VERSION_STRING_MESSAGE = 'This copy of the package version goes stale. Read it from the manifest.';
