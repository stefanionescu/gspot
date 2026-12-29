import { TYPESCRIPT_CONFIGURATION } from '#cli/config/settings/detected.ts';
import { ASTRO_RULES, ASTRO_TYPED_RULES, ASTRO_RULE_OPTIONS } from '#cli/config/configurations/framework.ts';
import { ASTRO_FILES, ASTRO_SCRIPT_FILES, TYPESCRIPT_ESLINT_PARSER } from '#cli/config/configurations/shared.ts';
import type { EslintScope, EslintBlockBuilder, ConfigurationBlocks } from '#cli/types/configurations/javascript.ts';

function buildAstroBlocks(scope: Pick<EslintScope, 'settings'>): ConfigurationBlocks {
    const blocks: ConfigurationBlocks = [
        {
            fields: { files: [...ASTRO_FILES, ...ASTRO_SCRIPT_FILES] },
            presets: [{ package: 'eslint-plugin-astro', path: 'configs.flat/recommended', merge: 'fields' }],
        },
        {
            fields: { files: ASTRO_FILES, rules: ASTRO_RULES },
            presets: [{ package: 'eslint-plugin-astro', path: 'configs.flat/jsx-a11y-recommended', merge: 'rules' }],
            calls: [
                { name: 'mergeRuleOptions', arguments: [{ value: ASTRO_RULE_OPTIONS }] },
                {
                    name: 'setRootFolder',
                    arguments: [{ value: [['languageOptions', 'parserOptions', 'tsconfigRootDir']] }],
                },
            ],
        },
    ];
    if (scope.settings.configurations.includes(TYPESCRIPT_CONFIGURATION)) {
        blocks.push(
            {
                fields: {
                    files: ASTRO_FILES,
                    rules: ASTRO_TYPED_RULES,
                    processor: 'astro/client-side-ts',
                    languageOptions: {
                        parserOptions: { project: true, projectService: false, extraFileExtensions: ['.astro'] },
                    },
                },
                calls: [{ name: 'setScriptParser', arguments: [TYPESCRIPT_ESLINT_PARSER] }],
            },
            {
                fields: { files: ASTRO_SCRIPT_FILES },
                presets: [{ package: 'typescript-eslint', path: 'configs.disableTypeChecked', merge: 'fields' }],
            },
        );
    }
    return blocks;
}

export const ASTRO_BLOCK_BUILDERS: Readonly<Record<string, EslintBlockBuilder>> = {
    astro: buildAstroBlocks,
};
