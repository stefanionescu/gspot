import { JSON_INDENT } from '#cli/config/tools/programs.ts';
import { splitDisabledRules } from '#cli/configurations/rule-options.ts';
import type { ConfigBuilder, PlannedConfig } from '#cli/types/configurations/shared.ts';
import { HTML_VALIDATE_RULES, HTML_VALIDATE_EXTENDS } from '#cli/config/configurations/html.ts';

/**
Build html-validate.json from the rules of a configuration. The rules that the scope ignores or its level leaves out
are off, and so are offRules.
*/
export function buildHtmlValidateFile(
    planned: PlannedConfig,
    rules: Readonly<Record<string, unknown>>,
    offRules: readonly string[],
): string {
    const { ignored, always, levelOff } = splitDisabledRules(planned);
    const disabled = [...new Set([...ignored, ...always, ...levelOff])];
    const off = Object.fromEntries([...disabled, ...offRules].map((rule) => [rule, 'off']));
    return JSON.stringify({ extends: HTML_VALIDATE_EXTENDS, rules: { ...rules, ...off } }, null, JSON_INDENT);
}

export const HTML_CONFIG_BUILDERS: Readonly<Record<string, ConfigBuilder>> = {
    'html/html-validate.json': (planned) => buildHtmlValidateFile(planned, HTML_VALIDATE_RULES, []),
};
