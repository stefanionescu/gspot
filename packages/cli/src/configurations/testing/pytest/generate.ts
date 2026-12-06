import { GLOB_EXCLUSION } from '#cli/config/system.ts';
import { buildScopePattern } from '#cli/settings/values/paths.ts';
import { ANY_FOLDER_PREFIX } from '#cli/config/repository/files.ts';
import type { ConfigBuilder, PlannedConfig } from '#cli/types/configurations/shared.ts';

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
pytest runs in the folder of the scope, and coverage reads a pattern that starts with no wildcard from that folder, so
each test file pattern drops the scope folder. coverage reads a backslash as a folder separator and a bracket as a
character class, also in the folder that it joins, and refuses a `]`. So each bracket becomes a `?`, and in a scope
folder whose name holds one, a pattern starts with a wildcard for the folders above the scope, then the scope folder.
coverage has no brace list, so each choice of one gets its own line, and it reads a backslash as a folder separator, so
an escape of any other character drops its backslash. A pattern that starts with `!` puts files back among the code files, and coverage has no pattern that does so: any omit
pattern that matches a file leaves it out. So such a pattern stays out of the list, and the files that it puts back stay
omitted by the pattern that matched them.
*/
function expandBraces(pattern: string): string[] {
    const list = COVERAGE_BRACE_LIST.exec(pattern);
    if (list === null) return [pattern];
    const before = pattern.slice(0, list.index);
    const after = pattern.slice(list.index + list[0].length);
    return (list[1] ?? '').split(',').flatMap((choice) => expandBraces(`${before}${choice}${after}`));
}

function buildCoverageFile(planned: PlannedConfig): string {
    const { scope } = planned;
    const folder = scope.path.replaceAll(COVERAGE_FOLDER_BRACKETS, () => COVERAGE_ANY_CHARACTER);
    const patterns = scope.settings.test_files
        .filter((pattern) => !NON_PYTHON_TEST_PATTERNS.has(pattern) && !GLOB_EXCLUSION.test(pattern))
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
