import { getTable } from '#cli/settings/tables.ts';
import { JSON_INDENT } from '#cli/config/tools/programs.ts';
import type { ConfigBuilder, PlannedConfig } from '#cli/types/configurations/shared.ts';
import { splitDisabledRules, assertRunningRuleOptions } from '#cli/configurations/rule-options.ts';
import { COMMITLINT_PARSER_PRESET, COMMITLINT_ERROR_SEVERITY } from '#cli/config/configurations/general.ts';

function buildCommitlintFile(planned: PlannedConfig): string {
    const { scopes } = planned.session;

    const commits = getTable(planned.scope.settings, 'commits');
    const commitlint = getTable(planned.scope.settings, 'tools.commitlint');
    const types = commits.types;
    const named = commits.scopes;
    const allowed =
        named.length > 0 ? named : scopes.filter(({ path }) => path !== '').map(({ path }) => path.split('/').at(-1));
    const rules: Record<string, readonly unknown[]> = {
        'type-enum': [COMMITLINT_ERROR_SEVERITY, 'always', types],
        ...planned.configuration.commitlint.rules,
    };
    if (allowed.length > 0) {
        rules['scope-enum'] = [COMMITLINT_ERROR_SEVERITY, 'always', allowed];
        rules['scope-case'] = [0];
    }
    const options = commitlint.rules;
    const running = new Set(
        Object.entries(rules)
            .filter(([, value]) => value[0] !== 0)
            .map(([name]) => name),
    );
    assertRunningRuleOptions({
        configured: Object.keys(options),
        running,
        allLevelRules: new Set<string>(),
        level: planned.level,
    });
    for (const [name, value] of Object.entries(options)) rules[name] = [COMMITLINT_ERROR_SEVERITY, ...value];
    const { ignored, always, levelOff } = splitDisabledRules(planned);
    const disabled = new Set([...ignored, ...always, ...levelOff]);
    for (const name of disabled) rules[name] = [0];
    return JSON.stringify({ parserPreset: COMMITLINT_PARSER_PRESET, rules }, null, JSON_INDENT);
}

export const COMMITS_CONFIG_BUILDERS: Readonly<Record<string, ConfigBuilder>> = {
    'commits/commitlint.json': buildCommitlintFile,
};
