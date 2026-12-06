import { splitDisabledRules } from '#cli/configurations/rule-options.ts';
import type { ConfigBuilder } from '#cli/types/configurations/shared.ts';

export const NGINX_CONFIG_BUILDERS: Readonly<Record<string, ConfigBuilder>> = {
    'nginx/gixy.cfg': (planned) => {
        const { ignored, always, levelOff } = splitDisabledRules(planned);
        const off = [...new Set([...ignored, ...always, ...levelOff])];
        return off.length === 0 ? '' : `skips = ${off.join(',')}`;
    },
};
