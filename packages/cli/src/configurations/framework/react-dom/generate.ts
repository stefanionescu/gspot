import { REACT_FILES } from '#cli/config/configurations/shared.ts';
import { REACT_NATIVE_CONFIGURATION } from '#cli/config/settings/detected.ts';
import { REACT_DOM_RULE_OPTIONS } from '#cli/config/configurations/framework.ts';
import type { EslintScope, EslintBlockBuilder, ConfigurationBlocks } from '#cli/types/configurations/javascript.ts';

function buildReactDomBlocks(scope: Pick<EslintScope, 'settings'>): ConfigurationBlocks {
    const blocks: ConfigurationBlocks = [];
    if (!scope.settings.configurations.includes(REACT_NATIVE_CONFIGURATION)) {
        blocks.push({
            fields: { files: REACT_FILES },
            presets: [{ package: 'eslint-plugin-jsx-a11y-x', path: 'configs.recommended', merge: 'rules' }],
            calls: [
                { name: 'addPlugins', arguments: [{ plugins: ['eslint-plugin-jsx-a11y-x'] }] },
                { name: 'mergeRuleOptions', arguments: [{ value: REACT_DOM_RULE_OPTIONS }] },
            ],
        });
    }
    return blocks;
}

export const REACT_DOM_BLOCK_BUILDERS: Readonly<Record<string, EslintBlockBuilder>> = {
    'react-dom': buildReactDomBlocks,
};
