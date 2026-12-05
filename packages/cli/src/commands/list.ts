import { isTable } from '#cli/system/tables.ts';
import type { Session } from '#cli/types/tools.ts';
import { openSession } from '#cli/engine/session.ts';
import { formatScope } from '#cli/repository/scopes.ts';
import type { PlannedCheck } from '#cli/types/engine.ts';
import type { CommandResult } from '#cli/types/system.ts';
import { formatCount } from '#cli/system/text/messages.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { findSettingSchema } from '#cli/settings/lookup.ts';
import type { Configuration } from '#cli/types/manifests.ts';
import type { Scope, Settings } from '#cli/types/settings.ts';
import { isRepositoryRun, isRootOnlyCheck } from '#cli/manifests/checks.ts';
import { planChecks, buildCheckState, formatCheckStatus } from '#cli/engine/plan/checks.ts';
import { formatSettingSource, listInheritedSettings } from '#cli/settings/values/inherit.ts';
import { listRemovedConfigurations, listSelectedConfigurations } from '#cli/settings/scopes.ts';
import type { SettingsListJson, CommandDefinition, ConfigurationsListJson } from '#cli/types/commands.ts';

import {
    KEY_GAP,
    NOT_SET,
    LIST_KINDS,
    VALUE_WIDTH,
    SCOPES_NAMED,
    LIST_ARGUMENT,
    REASON_HEADER,
    REMOVED_HEADING,
    SELECTED_HEADING,
    REASON_CONDITIONS,
    AVAILABLE_HEADING,
} from '#cli/config/commands/lookup.ts';

function formatScopeGroup(scopes: readonly string[]): string {
    const nested = scopes.filter((scopePath) => scopePath !== '');
    const named = nested.length === 1 ? formatScope(nested[0] as string) : formatCount(nested.length, 'scope');
    if (nested.length === 0) return formatScope('');
    return nested.length === scopes.length ? named : `${formatScope('')} and ${named}`;
}

/**
List the lines of one value. Each record of a record list takes its own line, because one line of several records
is too long to read.
*/
function formatValueLines(value: unknown): string[] {
    if (value === undefined) return [NOT_SET];
    if (Array.isArray(value) && value.length > 0 && value.every((record) => isTable(record)))
        return value.map((record) => JSON.stringify(record));
    return [JSON.stringify(value)];
}

function buildSettingsResult(session: Session): CommandResult {
    const settings = buildSettingRows(session.settings, session.scopes);
    const groups = Map.groupBy(settings, ({ setting, value, reasonFor, source }) =>
        JSON.stringify([setting, value, reasonFor, source]),
    );
    const width = Math.max(...settings.map((row) => row.setting.length)) + KEY_GAP;
    const lines = groups
        .values()
        .flatMap((rows) => {
            const [row] = rows as [(typeof settings)[number]];
            const values = formatValueLines(row.value);
            const [first] = values as [string];
            const isInline = values.length === 1 && first.length <= VALUE_WIDTH;
            const where = session.scopes.length === 1 ? '' : `  in ${formatScopeGroup(rows.map(({ scope }) => scope))}`;
            const condition = row.reasonFor === undefined ? '' : REASON_CONDITIONS[row.reasonFor];
            return [
                `${row.setting.padEnd(width)}${(isInline ? first : '').padEnd(VALUE_WIDTH)} ${condition.padEnd(REASON_HEADER.length)}  ${formatSettingSource(row.source)}${where}`,
                ...(isInline ? [] : values.map((value) => `${''.padEnd(width)}${value}`)),
            ];
        })
        .toArray();
    lines.unshift(`${'setting'.padEnd(width)}${'value'.padEnd(VALUE_WIDTH)} ${REASON_HEADER}  source`);
    return { text: `${lines.join('\n')}\n`, json: { settings } satisfies SettingsListJson, exitCode: 0 };
}

function listCheckStates(
    session: Session,
    configuration: Configuration,
    plannedChecks: Map<string, PlannedCheck[]>,
): ConfigurationsListJson['selected'][number]['checks'] {
    const listed = new Set<string>();
    return session.scopes.flatMap((scope) => {
        if (!scope.configurations.includes(configuration)) return [];
        return configuration.checks.flatMap((check) => {
            const path = isRepositoryRun(check) || isRootOnlyCheck(configuration, check) ? '' : scope.path;
            const key = JSON.stringify([path, check.id]);
            if (listed.has(key)) return [];
            listed.add(key);
            const state = buildCheckState(plannedChecks.get(path)?.findLast((each) => each.check.id === check.id));
            return [{ check: check.id, scope: path, ...state }];
        });
    });
}

function formatCheckStates(checks: ConfigurationsListJson['selected'][number]['checks']): string {
    const states = [...Map.groupBy(checks, (state) => formatCheckStatus(state))];
    const [only] = states as [[string, typeof checks]];
    if (states.length > 1)
        return states
            .map(([status, group]) => {
                const scopes = group.map(({ scope }) => scope);
                const place =
                    scopes.length > SCOPES_NAMED
                        ? formatScopeGroup(scopes)
                        : scopes.map((scope) => formatScope(scope)).join(', ');
                return `${status} in ${place}`;
            })
            .join('; ');
    return checks.length === 1 ? only[0] : `${only[0]} in ${formatScopeGroup(checks.map(({ scope }) => scope))}`;
}

function buildConfigurationsResult(session: Session): CommandResult {
    const configurations = listSelectedConfigurations(session.scopes);
    const names = new Set(configurations.map((configuration) => configuration.name));
    const plannedChecks = Map.groupBy(
        planChecks(session, { stage: 'any', keepLevelOff: true }),
        (check) => check.scope.path,
    );
    const selected = configurations.map((configuration) => ({
        name: configuration.name,
        checks: listCheckStates(session, configuration, plannedChecks),
    }));
    const available = readConfigurations()
        .values()
        .filter((configuration) => !names.has(configuration.name))
        .map((configuration) => ({ name: configuration.name, description: configuration.description }))
        .toArray();
    const lines = [SELECTED_HEADING];
    for (const configuration of selected) {
        lines.push(`  ${configuration.name}`);
        const groups = Map.groupBy(configuration.checks, ({ check }) => check);
        for (const [name, checks] of groups) lines.push(`    ${name}  ${formatCheckStates(checks)}`);
    }
    const removed = listRemovedConfigurations(session.settings);
    if (removed.length > 0) lines.push('', REMOVED_HEADING);
    for (const { name, scope, reason } of removed)
        lines.push(['', name, ...(scope === '' ? [] : [`scope ${scope}`]), reason].join('  '));
    lines.push('', AVAILABLE_HEADING);
    for (const configuration of available) lines.push(`  ${configuration.name}  ${configuration.description}`);
    return {
        text: `${lines.join('\n')}\n`,
        json: { selected, removed, available } satisfies ConfigurationsListJson,
        exitCode: 0,
    };
}

function buildSettingRows(settings: Settings, scopes: Scope[]): SettingsListJson['settings'] {
    return scopes.flatMap((scope) => {
        const scopePath = scope.path;
        const rows = listInheritedSettings(scope.availableSettings, settings, scopePath);
        return rows
            .filter(({ key }) => findSettingSchema(key) !== undefined)
            .map((row) => ({
                setting: row.key,
                value: row.value,
                source: row.origin,
                reasonFor: row.setting.reason_for,
                scope: scopePath,
            }));
    });
}

export const LIST_COMMAND: CommandDefinition<[(typeof LIST_KINDS)[number]]> = {
    name: 'list',
    arguments: [{ term: LIST_ARGUMENT, choices: LIST_KINDS, defaultValue: 'configurations' }],
    run: async ({ arguments: commandArguments, root }) => {
        const [kind] = commandArguments;
        const session = await openSession(root);
        return kind === 'settings' ? buildSettingsResult(session) : buildConfigurationsResult(session);
    },
};
