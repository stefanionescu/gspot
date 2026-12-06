import { getLimit } from '#cli/settings/tables.ts';
import { JSON_INDENT } from '#cli/config/tools/programs.ts';
import type { ConfigBuilder } from '#cli/types/configurations/shared.ts';
import { BIOME_TYPESCRIPT_FILES } from '#cli/config/configurations/javascript/projects.ts';

export const BIOME_CONFIG_BUILDERS: Readonly<Record<string, ConfigBuilder>> = {
    'javascript/biome.json': (planned) => {
        const javascriptLimit = getLimit(planned.scope.settings, 'max_cognitive_complexity', 'javascript');
        const typescriptLimit = getLimit(planned.scope.settings, 'max_cognitive_complexity', 'typescript');
        return JSON.stringify(
            {
                root: true,
                html: { experimentalFullSupportEnabled: true },
                vcs: { enabled: false },
                formatter: { enabled: false },
                assist: { enabled: false },
                linter: {
                    rules: {
                        preset: 'none',
                        complexity: {
                            noExcessiveCognitiveComplexity: {
                                level: 'error',
                                options: { maxAllowedComplexity: javascriptLimit },
                            },
                        },
                    },
                },
                overrides: [
                    {
                        includes: BIOME_TYPESCRIPT_FILES,
                        linter: {
                            rules: {
                                complexity: {
                                    noExcessiveCognitiveComplexity: {
                                        level: 'error',
                                        options: { maxAllowedComplexity: typescriptLimit },
                                    },
                                },
                            },
                        },
                    },
                ],
            },
            null,
            JSON_INDENT,
        );
    },
};
