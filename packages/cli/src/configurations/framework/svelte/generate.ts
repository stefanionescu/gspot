import { TYPESCRIPT_CONFIGURATION } from '#cli/config/settings/detected.ts';
import type { EslintBlockBuilder } from '#cli/types/configurations/javascript.ts';
import { SVELTE_FILES, SVELTE_RULES } from '#cli/config/configurations/framework.ts';
import { SVELTE_ESLINT_PARSER, TYPESCRIPT_ESLINT_PARSER } from '#cli/config/configurations/shared.ts';

export const SVELTE_BLOCK_BUILDERS: Readonly<Record<string, EslintBlockBuilder>> = {
    svelte: (scope) => {
        const isTyped = scope.settings.configurations.includes(TYPESCRIPT_CONFIGURATION);
        return [
            {
                fields: {},
                presets: [{ package: 'eslint-plugin-svelte', path: 'configs.recommended', merge: 'fields' }],
            },
            {
                fields: {
                    files: SVELTE_FILES,
                    languageOptions: { parserOptions: { extraFileExtensions: ['.svelte'], sourceType: 'module' } },
                    rules: SVELTE_RULES,
                },
                calls: [
                    {
                        name: 'setComponentParser',
                        arguments: [SVELTE_ESLINT_PARSER, ...(isTyped ? [TYPESCRIPT_ESLINT_PARSER] : [])],
                    },
                ],
            },
        ];
    },
};
