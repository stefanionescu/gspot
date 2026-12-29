import { escapeGlobLiteral } from '#cli/system/patterns.ts';
import type { EslintBlockBuilder } from '#cli/types/configurations/javascript.ts';

import {
    TS_PATTERN,
    NESTJS_RULES,
    SWAGGER_PACKAGE,
    NESTJS_INJECTABLE_FILTER_PATHS,
} from '#cli/config/configurations/framework.ts';

export const NESTJS_BLOCK_BUILDERS: Readonly<Record<string, EslintBlockBuilder>> = {
    nestjs: (scope) => {
        const { eslintFiles, path: scopePath, dependencies: scopeDependencies } = scope;
        const folder = escapeGlobLiteral(scopePath);
        const scopeTsPattern = scopePath === '' ? TS_PATTERN : `${folder}/${TS_PATTERN}`;
        return [
            {
                fields: {
                    files: eslintFiles.typed,
                    rules: NESTJS_RULES,
                },
            },
            {
                fields: {
                    files: eslintFiles.typescript,
                    rules: {
                        '@darraghor/nestjs-typed/injectable-should-be-provided': [
                            'error',
                            {
                                src: [scopeTsPattern],
                                filterFromPaths: NESTJS_INJECTABLE_FILTER_PATHS,
                            },
                        ],
                    },
                },
                calls: [
                    {
                        name: 'addPlugins',
                        arguments: [
                            { plugins: [{ package: '@darraghor/eslint-plugin-nestjs-typed', path: 'plugin' }] },
                        ],
                    },
                ],
                presets: [
                    {
                        package: '@darraghor/eslint-plugin-nestjs-typed',
                        path: 'configs.flatRecommended',
                        merge: 'rules',
                    },
                    ...(scopeDependencies.includes(SWAGGER_PACKAGE)
                        ? []
                        : [
                              {
                                  package: '@darraghor/eslint-plugin-nestjs-typed',
                                  path: 'configs.flatNoSwagger',
                                  merge: 'rules',
                              } as const,
                          ]),
                ],
            },
        ];
    },
};
