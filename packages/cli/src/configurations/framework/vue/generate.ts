import { TYPESCRIPT_CONFIGURATION } from '#cli/config/settings/detected.ts';
import type { EslintBlockBuilder } from '#cli/types/configurations/javascript.ts';
import { VUE_ESLINT_PARSER, TYPESCRIPT_ESLINT_PARSER } from '#cli/config/configurations/shared.ts';
import { VUE_FILES, VUE_RULES, VUE_SCOPE_RULES, VUE_TYPED_RULES } from '#cli/config/configurations/framework.ts';

export const VUE_BLOCK_BUILDERS: Readonly<Record<string, EslintBlockBuilder>> = {
    vue: (scope) => {
        const isTyped = scope.settings.configurations.includes(TYPESCRIPT_CONFIGURATION);
        return [
            {
                fields: {},
                presets: [{ package: 'eslint-plugin-vue', path: 'configs.flat/recommended', merge: 'fields' }],
            },
            { fields: { rules: VUE_SCOPE_RULES } },
            {
                fields: { files: VUE_FILES },
                presets: [
                    { package: 'eslint-plugin-vuejs-accessibility', path: 'configs.flat/recommended', merge: 'fields' },
                ],
            },
            {
                fields: {
                    files: VUE_FILES,
                    languageOptions: { parserOptions: { extraFileExtensions: ['.vue'], sourceType: 'module' } },
                    rules: { ...(isTyped && VUE_TYPED_RULES), ...VUE_RULES },
                },
                calls: [
                    {
                        name: 'setComponentParser',
                        arguments: [VUE_ESLINT_PARSER, ...(isTyped ? [TYPESCRIPT_ESLINT_PARSER] : [])],
                    },
                ],
            },
        ];
    },
};
