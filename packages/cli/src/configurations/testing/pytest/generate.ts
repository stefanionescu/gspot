import { buildScopePattern } from '#cli/settings/values/paths.ts';
import { NON_PYTHON_TEST_PATTERNS } from '#cli/config/configurations/testing.ts';
import type { ConfigBuilder, PlannedConfig } from '#cli/types/configurations/shared.ts';

/**
pytest runs in the folder of the scope, and coverage reads a pattern that starts with no wildcard from that folder, so
each test file pattern drops the scope folder.
*/
function buildCoverageFile(planned: PlannedConfig): string {
    const { scope } = planned;
    const patterns = scope.settings.test_files
        .filter((pattern) => !NON_PYTHON_TEST_PATTERNS.has(pattern))
        .flatMap((pattern) => buildScopePattern(pattern, scope.path) ?? [])
        .map((pattern) => `    ${pattern}`);
    return ['[run]', 'omit =', ...patterns, ''].join('\n');
}

export const PYTEST_CONFIG_BUILDERS: Readonly<Record<string, ConfigBuilder>> = {
    'pytest/coveragerc': buildCoverageFile,
};
