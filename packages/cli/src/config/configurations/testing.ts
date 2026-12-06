import { COPIES_FOLDER } from '#cli/config/repository/git.ts';

// pytest checks
export const COVERAGE_CONFIG_FLAG = '--cov-config=';
export const COVERAGE_INI_FILES = ['setup.cfg', 'tox.ini'] as const;
export const COVERAGE_INI_SECTION = /^[\t ]*\[coverage:run\][\t ]*\r?$/mu;
export const COVERAGE_RC_FILE = '.coveragerc';

// pytest generated config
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
