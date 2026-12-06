import { findCheck } from '#cli/manifests/checks.ts';
import { CODE_MARK } from '#cli/config/commands/help.ts';
import { UNQUOTED_ARGUMENT } from '#cli/config/system.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { CHECK_CODE } from '#cli/configurations/registry.ts';
import { formatIgnoreCommand } from '#cli/settings/ignores.ts';
import type { Session, ScopeCheck } from '#cli/types/tools.ts';
import { buildCheckDescription } from '#cli/engine/reference.ts';
import { isConfigurationSelected } from '#cli/settings/scopes.ts';
import type { Check, Configuration } from '#cli/types/manifests.ts';
import { readRuleFiles } from '#cli/generation/builders/rule-files.ts';
import { SETTINGS_BY_CONFIGURATION } from '#cli/settings/available.ts';
import { checkGeneratorOutputs } from '#cli/configurations/generator-outputs.ts';
import { GENERATOR_OUTPUT_EXPLANATIONS } from '#cli/config/configurations/shared.ts';
import type { CheckIgnore, Explanation, CheckExplanation } from '#cli/types/commands.ts';

import {
    ALL_PATHS_TEXT,
    IGNORE_RULE_LABEL,
    REPOSITORY_COMMAND,
    IGNORE_PATHS_LABEL,
    IGNORE_REASON_LINE,
    RUN_IN_COPY_MESSAGE,
    SELECTED_YES_MESSAGE,
    REPOSITORY_IGNORES_HEADING,
} from '#cli/config/commands/lookup.ts';

function listCheckIgnores(session: Session | undefined, checkId: string, cwd: string): CheckIgnore[] {
    if (session === undefined) return [];
    return session.settings.ignore
        .filter((ignore) => ignore.check === checkId)
        .map(({ rule, paths, reason }) => ({
            rule,
            paths,
            reason,
            command: formatIgnoreCommand('unignore', { check: checkId, rule, paths }, { root: session.root, cwd }),
        }));
}

function formatCheckIgnore(ignore: CheckIgnore): string {
    const paths = ignore.paths === undefined ? ALL_PATHS_TEXT : `in ${ignore.paths.join(', ')}`;
    const target = ignore.rule === undefined ? paths : `rule ${ignore.rule} ${paths}`;
    return `  ${target}: ${ignore.reason}  (undo: ${ignore.command})`;
}

function formatRepositoryUse(facts: CheckExplanation): string[] {
    const lines: string[] = [];
    if (facts.command !== null) {
        const quotedCommand = facts.command
            .map((argument) =>
                UNQUOTED_ARGUMENT.test(argument) ? argument : `'${argument.replaceAll("'", "'\"'\"'")}'`,
            )
            .join(' ');
        lines.push(`Command: ${quotedCommand}`, `Paths: ${(facts.paths ?? []).join(', ')}`);
    }
    if (facts.selected !== null)
        lines.push(
            facts.selected
                ? SELECTED_YES_MESSAGE
                : `Selected in this repository: no (gspot add ${String(facts.configuration)})`,
        );
    if (facts.ignores.length > 0)
        lines.push(REPOSITORY_IGNORES_HEADING, ...facts.ignores.map((ignore) => formatCheckIgnore(ignore)));
    return lines;
}

function formatCheckExplanation(facts: CheckExplanation): string {
    const { settingNames: settings, ruleFiles, minVersions } = facts;
    const source = facts.configuration === null ? REPOSITORY_COMMAND : `${facts.configuration} configuration`;
    const lines = [
        `${facts.check}  (${source}, ${facts.stage} stage, ${facts.level} level)`,
        '',
        `What it looks for: ${facts.summary.replaceAll(CODE_MARK, '')}`,
        `Why it matters: ${facts.why.replaceAll(CODE_MARK, '')}`,
        `What to do: ${facts.help.replaceAll(CODE_MARK, '')}`,
        ...(facts.condition?.setting === undefined ? [] : [`Required setting: ${facts.condition.setting}`]),
        ...Object.entries(minVersions).map(([name, version]) => `Needs ${name} ${version} or newer.`),
        '',
        IGNORE_REASON_LINE,
        ...[
            { label: IGNORE_PATHS_LABEL, command: facts.turnOff.paths },
            { label: IGNORE_RULE_LABEL, command: facts.turnOff.rule },
        ].flatMap(({ label, command }) => (command === null ? [] : [`${label}: ${command}`])),
        ...(facts.runInCopy === true ? [RUN_IN_COPY_MESSAGE] : []),
        ...(settings.length === 0
            ? []
            : [`Settings that change it: ${settings.join(', ')} (gspot set <setting> <value>)`]),
        ...(ruleFiles.length === 0 ? [] : [`Rule files that state it: ${ruleFiles.join(', ')}`]),
        ...formatRepositoryUse(facts),
    ];
    return `${lines.join('\n')}\n`;
}

function buildCheckOrigin(
    { check, configuration }: Pick<ScopeCheck, 'check' | 'configuration'>,
    session: Session | undefined,
): Pick<CheckExplanation, 'configuration' | 'command' | 'paths' | 'selected'> {
    if (configuration !== undefined) {
        const selected = session === undefined ? null : isConfigurationSelected(session.scopes, configuration.name);
        return { configuration: configuration.name, command: null, paths: null, selected };
    }
    const paths = check.files?.paths ?? null;
    return { configuration: null, command: check.command ?? null, paths, selected: null };
}

function listToolSettings(configuration: Configuration | undefined, toolName: string | undefined): string[] {
    if (configuration === undefined || toolName === undefined) return [];
    return (SETTINGS_BY_CONFIGURATION.get(configuration.name) ?? [])
        .filter((setting) => setting.name.startsWith(`tools.${toolName}.`))
        .map((setting) => setting.name);
}

function listInstalledRuleFiles(check: Check, session: Session | undefined): string[] {
    if (check.rules === undefined || session === undefined) return [];
    const installedRules = new Set(readRuleFiles(session).map((file) => file.path));
    return check.rules.filter((path) => installedRules.has(path));
}

function buildCheckFacts(
    found: Pick<ScopeCheck, 'check' | 'configuration'>,
    session: Session | undefined,
    cwd: string,
): CheckExplanation {
    const { check, configuration } = found;
    const { toolName, crashPattern, minVersions, turnOff } = buildCheckDescription(
        check,
        readConfigurations().values().toArray(),
        (
            CHECK_CODE[check.id] ??
            (check.generator_outputs === undefined
                ? undefined
                : { check: checkGeneratorOutputs, explanations: GENERATOR_OUTPUT_EXPLANATIONS })
        )?.explanations,
    );
    const { selected, ...origin } = buildCheckOrigin(found, session);
    return {
        check: check.id,
        ...origin,
        stage: check.stage,
        level: check.level,
        summary: check.summary,
        why: check.why,
        help: check.help,
        condition: check.when ?? null,
        crashPattern: crashPattern ?? null,
        runInCopy: check.run_in_copy ?? null,
        minVersions,
        turnOff: { ...turnOff, rule: turnOff.rule ?? null },
        settingNames: listToolSettings(configuration, toolName),
        ruleFiles: listInstalledRuleFiles(check, session),
        selected,
        ignores: listCheckIgnores(session, check.id, cwd),
    };
}

export function buildCheckExplanation(
    session: Session | undefined,
    checkId: string,
    cwd: string,
): Explanation | undefined {
    const found = findCheck(checkId, session?.settings.commandChecks);
    if (found === undefined) return undefined;
    const facts = buildCheckFacts(found, session, cwd);
    return { kind: 'check', subject: checkId, text: formatCheckExplanation(facts), facts };
}
