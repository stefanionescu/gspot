import { buildScopePattern } from '#cli/settings/values/paths.ts';
import { ANY_FOLDER_PREFIX } from '#cli/config/repository/files.ts';
import type { ConfigBuilder, PlannedConfig } from '#cli/types/configurations/shared.ts';
import { listPythonTestPatterns } from '#cli/configurations/language/python/generate.ts';

import {
    COVERAGE_ESCAPE,
    COVERAGE_BRACE_LIST,
    COVERAGE_ANY_CHARACTER,
    COVERAGE_WILDCARD_START,
    NON_PYTHON_TEST_PATTERNS,
    COVERAGE_FOLDER_BRACKETS,
    COVERAGE_ESCAPED_BRACKETS,
} from '#cli/config/configurations/testing.ts';

/**
Coverage reads one pattern per line and has no brace lists. Expand each choice before writing the file.
*/
function expandBraces(pattern: string): string[] {
    const list = COVERAGE_BRACE_LIST.exec(pattern);
    if (list === null) return [pattern];
    const before = pattern.slice(0, list.index);
    const after = pattern.slice(list.index + list[0].length);
    return (list[1] ?? '').split(',').flatMap((choice) => expandBraces(`${before}${choice}${after}`));
}

/**
Coverage resolves each pattern from the scope folder. It treats backslashes as separators and brackets as
character classes. Escape brackets in the scope with a wildcard prefix so coverage skips the invalid prefix.
*/
function buildCoverageFile(planned: PlannedConfig): string {
    const { scope } = planned;
    const folder = scope.path.replaceAll(COVERAGE_FOLDER_BRACKETS, () => COVERAGE_ANY_CHARACTER);
    const patterns = listPythonTestPatterns(planned)
        .filter((pattern) => !NON_PYTHON_TEST_PATTERNS.has(pattern))
        .flatMap((pattern) => buildScopePattern(pattern, scope.path) ?? [])
        .flatMap((pattern) => expandBraces(pattern))
        .map((pattern) => {
            const source = pattern
                .replaceAll(COVERAGE_ESCAPED_BRACKETS, () => COVERAGE_ANY_CHARACTER)
                .replaceAll(COVERAGE_ESCAPE, (_escape, character: string) => character);
            return folder === scope.path || COVERAGE_WILDCARD_START.test(source)
                ? source
                : `${ANY_FOLDER_PREFIX}${folder}/${source}`;
        })
        .map((pattern) => `    ${pattern}`);
    return ['[run]', 'omit =', ...patterns, ''].join('\n');
}

export const PYTEST_CONFIG_BUILDERS: Readonly<Record<string, ConfigBuilder>> = {
    'pytest/coveragerc': buildCoverageFile,
};
