import { COPIES_FOLDER } from '#cli/config/repository/git.ts';

// pytest checks
export const COVERAGE_CONFIG_FLAG = '--cov-config=';
export const COVERAGE_INI_FILES = ['setup.cfg', 'tox.ini'] as const;
export const COVERAGE_INI_SECTION = /^[\t ]*\[coverage:run\][\t ]*\r?$/mu;
export const COVERAGE_RC_FILE = '.coveragerc';
// pytest reads the text after a [ of a test path as a test parameter.
export const PARAMETRIZED_TEST_PATH = /\[/u;
export const PYTEST_FOLDER_ARGUMENT = '.';

// pytest generated config
export const COVERAGE_ANY_CHARACTER = '?';
// The innermost brace list of a pattern, with no backslash before its opening brace.
export const COVERAGE_BRACE_LIST = /(?<!\\)\{([^,{}]*,[^{}]*)\}/u;
export const COVERAGE_ESCAPE = /\\(.)/gu;
export const COVERAGE_ESCAPED_BRACKETS = /\\[[\]]/gu;
export const COVERAGE_FOLDER_BRACKETS = /[[\]]/gu;
// coverage reads a pattern that starts with a wildcard as it is, and joins any other to the folder where pytest runs.
export const COVERAGE_WILDCARD_START = /^[*?]/u;
export const NON_PYTHON_TEST_PATTERNS: ReadonlySet<string> = new Set([
    '**/*.test.*',
    '**/*.spec.*',
    '**/*Tests.swift',
    '**/__tests__/**',
]);

// test titles
export const VAGUE_TEST_TITLE_WORDS = [
    'works',
    'happy path',
    'edge case',
    'edge cases',
    'test1',
    'removed',
    'no longer',
    'anymore',
    'deprecated',
    'legacy',
] as const;

// vitest checks
export const COPIES_EXCLUDE_GLOB = `**/${COPIES_FOLDER}/**`;
export const COVERAGE_ALL_OFF_FLAG = '--coverage.all=false';
