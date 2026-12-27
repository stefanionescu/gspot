import { readConfigurations } from '#cli/manifests/read.ts';
import { RULE_TABLES } from '#cli/config/settings/tables.ts';
import { isTable, findValueAt } from '#cli/system/tables.ts';
import { settingsSchema } from '#cli/schemas/settings/file.ts';
import { validateKeys } from '#cli/settings/validation/keys.ts';
import { shipped, listChecksById } from '#cli/manifests/checks.ts';
import { buildAvailableSettings } from '#cli/settings/available.ts';
import type { WrittenConfiguration } from '#cli/types/manifests.ts';
import { REMOVED_CONFIGURATIONS } from '#cli/config/settings/validation.ts';
import { formatCodeList, selectSimilarNames } from '#cli/system/text/messages.ts';
import { listRuleSettings, formatRuleSettingRefusal } from '#cli/settings/rules.ts';
import type { Settings, SettingsError, WrittenScopeTable } from '#cli/types/settings.ts';
import { listWrittenScopes, selectConfigurationsForScope } from '#cli/settings/scopes.ts';
import { validateSwiftTargets, validateSettingReasons } from '#cli/settings/validation/reasons.ts';
import { findRequirementChain, selectConfigurations, listUnknownConfigurations } from '#cli/manifests/select.ts';

import {
    validateScopePaths,
    validateRuleExcludes,
    validateRuleFilePaths,
    validatePluginVersions,
} from '#cli/settings/validation/files.ts';

function listRuleTables({ table, keyPath }: WrittenScopeTable) {
    const eslint = table.tools?.eslint;
    const overrides = eslint !== undefined && 'override' in eslint ? eslint.override : [];
    return [
        ...Object.entries(RULE_TABLES).map(([tool, { check }]) => ({
            check,
            rules: findValueAt(table.tools, [tool, 'rules']),
            keyPath: [...keyPath, 'tools', tool, 'rules'],
        })),
        ...overrides.map((override, index) => ({
            check: RULE_TABLES.eslint.check,
            rules: override.rules,
            keyPath: [...keyPath, 'tools', 'eslint', 'override', index, 'rules'],
        })),
    ];
}

function validateSettingRules(settings: Settings): SettingsError[] {
    return listWrittenScopes(settings)
        .flatMap((written) => listRuleTables(written))
        .flatMap(({ check, rules, keyPath }) => {
            if (!isTable(rules)) return [];
            return Object.keys(rules).flatMap((rule) => {
                const owners = listRuleSettings(check, rule);
                if (owners.length === 0) return [];
                return [{ keyPath: [...keyPath, rule], message: formatRuleSettingRefusal(rule, owners) }];
            });
        });
}

function validateRemovedConfigurations(settings: Settings): SettingsError[] {
    const configurations = readConfigurations();
    const errors: SettingsError[] = [];
    for (const { table, scopePath, keyPath } of listWrittenScopes(settings)) {
        for (const name of table.configurations)
            if (Object.hasOwn(table.removed_configurations, name))
                errors.push({
                    keyPath: [...keyPath, 'configurations'],
                    message: `${name} is both selected and removed. Keep it in only one list.`,
                });
        const selected = selectConfigurationsForScope(settings, scopePath).map((configuration) => configuration.name);
        for (const name of Object.keys(table.removed_configurations)) {
            const removedPath = [...keyPath, REMOVED_CONFIGURATIONS, name];
            if (configurations.get(name)?.always_selected === true) {
                errors.push({
                    keyPath: removedPath,
                    message: `${name} is always on, so you cannot add or remove it. To run more or fewer of its checks, run gspot set level. To ignore one check, run gspot ignore.`,
                });
                continue;
            }
            const chain = selected
                .filter((kept) => kept !== name)
                .map((kept) => findRequirementChain(name, kept, new Set()))
                .find((found) => found !== undefined);
            if (chain !== undefined)
                errors.push({
                    keyPath: removedPath,
                    message: `Cannot remove ${name}: ${chain.join(' requires ')}. Remove ${chain[0] as string} first, or keep ${name}.`,
                });
        }
    }
    return errors;
}

function validateUniqueIgnores(settings: Settings): SettingsError[] {
    const seen = new Map<string, number>();
    return settings.ignore.flatMap(({ check, rule, reason, paths }, index) => {
        const key = JSON.stringify([check, rule, reason, paths?.toSorted()]);
        const previous = seen.get(key);
        if (previous !== undefined)
            return [
                {
                    keyPath: ['ignore', index],
                    message: `This ignore repeats ignore.${String(previous)}. Keep one record.`,
                },
            ];
        seen.set(key, index);
        return [];
    });
}

function validateCheckIds(settings: Settings): SettingsError[] {
    shipped.checks ??= listChecksById(readConfigurations().values());
    const bundledChecks = shipped.checks;
    const checks = [...shipped.checks.keys(), ...Object.keys(settings.commandChecks)];
    return [
        ...Object.values(settings.commandChecks).flatMap((commandCheck, index) =>
            bundledChecks.has(commandCheck.id)
                ? {
                      keyPath: ['command_check', index, 'id'],
                      message: `The command check ${commandCheck.id} has the same ID as a configuration check. Give it another ID.`,
                  }
                : [],
        ),
        ...settings.ignore.flatMap((ignore, index) => {
            if (ignore.check === undefined || checks.includes(ignore.check)) return [];
            const near = selectSimilarNames(ignore.check, checks);
            const suggestion = near.length === 0 ? '' : ` Did you mean ${formatCodeList(near)}?`;
            return [
                {
                    keyPath: ['ignore', index, 'check'],
                    message: `There is no check called ${ignore.check}.${suggestion}`,
                },
            ];
        }),
    ];
}

export function validateSettings(settings: Settings, root: string, selecting: readonly string[] = []): SettingsError[] {
    const written: WrittenConfiguration[] = [
        ...settings.configurations.map((name, index) => ({ name, keyPath: ['configurations', index] })),
        ...settings.scopes.values().flatMap((scope, scopeIndex) =>
            scope.configurations.map((name, index) => ({
                name,
                keyPath: ['scope', scopeIndex, 'configurations', index],
            })),
        ),
    ];
    const removed: WrittenConfiguration[] = [
        ...Object.keys(settings.removed_configurations).map((name) => ({
            name,
            keyPath: [REMOVED_CONFIGURATIONS, name],
        })),
        ...settings.scopes.values().flatMap((scope, scopeIndex) =>
            Object.keys(scope.removed_configurations).map((name) => ({
                name,
                keyPath: ['scope', scopeIndex, REMOVED_CONFIGURATIONS, name],
            })),
        ),
    ];
    const unknown = listUnknownConfigurations([...written, ...removed]);
    if (unknown.length > 0) return unknown;
    const scopes = new Map(
        settings.scopes
            .keys()
            .map((scopePath) => [
                scopePath,
                buildAvailableSettings(selectConfigurationsForScope(settings, scopePath), settings.level),
            ]),
    );
    const rootKeys = buildAvailableSettings(selectConfigurationsForScope(settings, ''), settings.level);
    const configurations = readConfigurations();
    const alwaysAccepted = new Set([
        ...configurations.values().filter((configuration) => configuration.always_selected),
        ...selectConfigurations(selecting.filter((name) => configurations.has(name))),
    ]);
    const errors: SettingsError[] = [
        ...validateRemovedConfigurations(settings),
        ...validateSettingReasons(settingsSchema, settings.written, []),
        ...validateSettingRules(settings),
        ...validateSwiftTargets(settings, rootKeys),
        ...validateCheckIds(settings),
        ...validateUniqueIgnores(settings),
        ...validateRuleExcludes(settings.rule_files.exclude),
        ...validateScopePaths(root, settings),
        ...validateRuleFilePaths(root, settings),
        ...validatePluginVersions(settings),
        ...validateKeys(rootKeys, settings, scopes, buildAvailableSettings([...alwaysAccepted], settings.level)),
    ];
    return errors;
}
