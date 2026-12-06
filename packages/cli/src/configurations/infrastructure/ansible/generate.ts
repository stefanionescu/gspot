import { stringify } from 'yaml';
import { splitDisabledRules } from '#cli/configurations/rule-options.ts';
import type { ConfigBuilder } from '#cli/types/configurations/shared.ts';
import { LEVEL_PROFILES } from '#cli/config/configurations/infrastructure.ts';

export const ANSIBLE_CONFIG_BUILDERS: Readonly<Record<string, ConfigBuilder>> = {
    'ansible/ansible-lint.yml': (planned) => {
        const { ignored, always, levelOff } = splitDisabledRules(planned);
        return stringify({
            profile: LEVEL_PROFILES[planned.level],
            skip_list: [...new Set([...ignored, ...always, ...levelOff])],
        });
    },
};
