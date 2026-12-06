import type { Session } from '#cli/types/tools.ts';
import { GSPOT_ADD } from '#cli/config/manifests.ts';
import { CODE_MARK } from '#cli/config/commands/help.ts';
import { UNQUOTED_ARGUMENT } from '#cli/config/system.ts';
import { checkStageSchema } from '#cli/schemas/manifests/checks.ts';
import { listRemovedConfigurations } from '#cli/settings/scopes.ts';
import { readRuleFiles } from '#cli/generation/builders/rule-files.ts';
import { SETTINGS_BY_CONFIGURATION } from '#cli/settings/available.ts';
import { formatDetectionConditions } from '#cli/manifests/reference.ts';
import { listRuleFiles, readConfigurations } from '#cli/manifests/read.ts';
import type { Explanation, ConfigurationExplanation } from '#cli/types/commands.ts';

import {
    TOOL_PINS,
    DETECTED_BY,
    FILES_LABEL,
    REQUIRES_LABEL,
    SETTINGS_LABEL,
    EXCLUSIONS_LABEL,
    REPOSITORY_PLACE,
    RULE_FILES_LABEL,
    TEST_FILES_MESSAGE,
    ESLINT_FILES_MESSAGE,
    LANGUAGE_FILES_MESSAGE,
    PRETTIER_FILES_MESSAGE,
} from '#cli/config/commands/lookup.ts';

function listConfigurationRemovals(session: Session | undefined, name: string): ConfigurationExplanation['removed'] {
    return (session === undefined ? [] : listRemovedConfigurations(session.settings))
        .filter((removal) => removal.name === name)
        .map(({ scope, reason }) => ({
            scope,
            reason,
            command: [
                GSPOT_ADD,
                name,
                ...(scope === ''
                    ? []
                    : ['--scope', UNQUOTED_ARGUMENT.test(scope) ? scope : `'${scope.replaceAll("'", "'\"'\"'")}'`]),
            ].join(' '),
        }));
}

function formatRemovals(removed: ConfigurationExplanation['removed']): string[] {
    return removed.map(({ scope, reason, command }) => {
        const where = scope === '' ? REPOSITORY_PLACE : `in scope ${scope}`;
        return `Removed ${where}: ${reason}  (undo: ${command})`;
    });
}

export function buildConfigurationExplanation(session: Session | undefined, name: string): Explanation | undefined {
    const configuration = readConfigurations().get(name);
    if (configuration === undefined) return undefined;
    const facts: ConfigurationExplanation = {
        name: configuration.name,
        group: configuration.group,
        title: configuration.title,
        description: configuration.description,
        requires: configuration.requires,
        tools: configuration.tools.map((tool) =>
            tool.version === undefined ? tool.name : `${tool.name} ${tool.version}`,
        ),
        checks: configuration.checks.map((check) => ({ check: check.id, stage: check.stage })),
        settingNames: (SETTINGS_BY_CONFIGURATION.get(configuration.name) ?? []).map((setting) => setting.name),
        ruleFiles: (session === undefined ? [] : readRuleFiles(session))
            .filter((file) => listRuleFiles(configuration).some((rule) => rule.path === file.path))
            .map((file) => file.path),
        alwaysSelected: configuration.always_selected,
        removed: listConfigurationRemovals(session, name),
    };
    const { detect, files } = configuration;
    const detection = formatDetectionConditions(detect);
    const lists = [
        {
            label: DETECTED_BY,
            values: detection.conditions.map((condition) => condition.replaceAll(CODE_MARK, '')),
        },
        {
            label: EXCLUSIONS_LABEL,
            values: detection.exclusions.map((condition) => condition.replaceAll(CODE_MARK, '')),
        },
        { label: FILES_LABEL, values: [...files.extensions, ...files.filenames, ...files.paths, ...files.tags] },
        { label: FILES_LABEL, values: files.languages ? [LANGUAGE_FILES_MESSAGE] : [] },
        { label: FILES_LABEL, values: files.test_files ? [TEST_FILES_MESSAGE] : [] },
        { label: FILES_LABEL, values: files.prettier_plugins ? [PRETTIER_FILES_MESSAGE] : [] },
        { label: FILES_LABEL, values: files.eslint_plugins ? [ESLINT_FILES_MESSAGE] : [] },
        { label: REQUIRES_LABEL, values: facts.requires },
        { label: TOOL_PINS, values: facts.tools },
        ...checkStageSchema.options.map((stage) => ({
            label: `Checks at ${stage}`,
            values: facts.checks.filter((check) => check.stage === stage).map((check) => check.check),
        })),
        { label: SETTINGS_LABEL, values: facts.settingNames },
        { label: RULE_FILES_LABEL, values: facts.ruleFiles },
    ];
    const lines = [
        `${facts.title} (${facts.group} configuration)`,
        '',
        facts.description,
        '',
        ...lists.filter(({ values }) => values.length > 0).map(({ label, values }) => `${label}: ${values.join(', ')}`),
        ...formatRemovals(facts.removed),
    ];
    return { kind: 'configuration', subject: name, text: `${lines.join('\n')}\n`, facts };
}
