import { isDeepStrictEqual } from 'node:util';
import { LEVELS } from '#cli/config/manifests.ts';
import { CheckStop } from '#cli/system/errors.ts';
import { formatIgnoreCommand } from '#cli/settings/ignores.ts';
import { parseAcceptedSettings } from '#cli/settings/parse.ts';
import { SETTINGS_FILE } from '#cli/config/repository/files.ts';
import { WEAKENINGS_CHECK } from '#cli/config/settings/file.ts';
import { isWeakening } from '#cli/settings/validation/reasons.ts';
import { getSettingValue } from '#cli/settings/values/inherit.ts';
import { listWrittenKeys } from '#cli/settings/values/written.ts';
import { buildAvailableSettings } from '#cli/settings/available.ts';
import type { Weakening } from '#cli/types/configurations/general.ts';
import type { Settings, IgnoreRecord, SettingsTable } from '#cli/types/settings.ts';
import type { CheckCode, CheckSession, BuiltInCheckResult } from '#cli/types/engine.ts';
import { buildRuleLookup } from '#cli/configurations/general/structure/checks/rule-lookup.ts';
import { listRemovedConfigurations, selectConfigurationsForScope } from '#cli/settings/scopes.ts';
import { readHead, listCommittedPaths, readCommittedTexts } from '#cli/repository/revisions/files.ts';
import { listAllowedImportRules } from '#cli/configurations/general/structure/checks/allowed-imports.ts';

import {
    EVERY_CHECK,
    WEAKENING_FIXES,
    WEAKENING_RULES,
    SHIPPED_ESLINT_RULES,
    WEAKENING_EXPLANATIONS,
    WEAKENING_UNCHANGED_NOTE,
    WEAKENING_ADDED_FILE_NOTE,
} from '#cli/config/configurations/gspot.ts';

function listIgnoreWeakenings(base: IgnoreRecord[], head: IgnoreRecord[]): Weakening[] {
    return head.flatMap((record) => {
        const same = base.filter(({ check, rule }) => check === record.check && rule === record.rule);
        if (same.some(({ paths }) => paths === undefined)) return [];
        const held = new Set(same.flatMap(({ paths = [] }) => paths));
        const added = (record.paths ?? ['every path']).filter((path) => !held.has(path));
        if (added.length === 0) return [];
        const name = [record.check ?? EVERY_CHECK, ...(record.rule === undefined ? [] : [record.rule])].join(' ');
        return [
            {
                rule: WEAKENING_RULES.ignore,
                file: SETTINGS_FILE,
                change: `An ignore of ${name} covers ${added.join(', ')}`,
                reason: record.reason,
            },
        ];
    });
}

/**
List each table of `settings`, the root table and each scope table, with the table of the same scope in `other`.
*/
function listScopeTablePairs(
    settings: Settings,
    other: Settings,
): Array<{ scopePath: string; table: SettingsTable; counterpart: SettingsTable | undefined }> {
    const others = new Map<string, SettingsTable>([['', other], ...other.scopes]);
    const tables: Array<[string, SettingsTable]> = [['', settings], ...settings.scopes];
    return tables.map(([scopePath, table]) => ({ scopePath, table, counterpart: others.get(scopePath) }));
}

function listConfigurationWeakenings(base: Settings, head: Settings, tracked: string[]): Weakening[] {
    const removals = listRemovedConfigurations(head);
    return listScopeTablePairs(base, head).flatMap(({ scopePath, table, counterpart: kept }) => {
        if (
            kept === undefined &&
            tracked.every((path) => !(scopePath === '' || path === scopePath || path.startsWith(`${scopePath}/`)))
        )
            return [];
        const removed = new Set([
            ...table.configurations.filter((name) => kept?.configurations.includes(name) !== true),
            ...(kept === undefined ? [] : Object.keys(kept.removed_configurations)).filter(
                (name) => !Object.hasOwn(table.removed_configurations, name),
            ),
        ]);
        const place = scopePath === '' ? '' : ` in ${scopePath}`;
        return [...removed].map((name) => ({
            rule: WEAKENING_RULES.configuration,
            file: SETTINGS_FILE,
            change: `The configuration ${name} goes${place}`,
            reason: removals.find((each) => each.scope === scopePath && each.name === name)?.reason,
        }));
    });
}

function listSwitchWeakenings(base: Settings, head: Settings): Weakening[] {
    const file = SETTINGS_FILE;
    const excluded = head.rule_files.exclude.filter((path) => !base.rule_files.exclude.includes(path));
    return [
        ...(LEVELS.indexOf(head.level) < LEVELS.indexOf(base.level)
            ? [{ rule: WEAKENING_RULES.level, file, change: `The level drops from ${base.level} to ${head.level}` }]
            : []),
        ...(base.hooks.enabled && !head.hooks.enabled
            ? [{ rule: WEAKENING_RULES.hooks, file, change: 'The Git hooks turn off' }]
            : []),
        ...(base.rule_files.enabled && !head.rule_files.enabled
            ? [{ rule: WEAKENING_RULES.ruleFiles, file, change: 'The rule files turn off' }]
            : []),
        ...excluded.map((path) => ({
            rule: WEAKENING_RULES.ruleFiles,
            file,
            change: `The rule files leave out ${path}`,
        })),
    ];
}

function listSettingMoves(base: Settings, head: Settings): Weakening[] {
    return listScopeTablePairs(head, base).flatMap(({ scopePath, table, counterpart: previous }) => {
        if (previous === undefined) return [];
        const available = buildAvailableSettings(selectConfigurationsForScope(head, scopePath), head.level);
        const keys = new Set([...listWrittenKeys(table, available), ...listWrittenKeys(previous, available)]);
        const place = scopePath === '' ? '' : ` in ${scopePath}`;
        return [...keys].flatMap((key) => {
            const moved = getSettingValue(available, head, key, scopePath);
            const before = getSettingValue(available, base, key, scopePath);
            if (moved === undefined || !isWeakening(moved.setting, moved.value, before?.value)) return [];
            const values = `from ${JSON.stringify(before?.value)} to ${JSON.stringify(moved.value)}`;
            return [
                {
                    rule: WEAKENING_RULES.setting,
                    file: SETTINGS_FILE,
                    change: `${key} moves ${values}${place}`,
                    reason: moved.reason,
                },
            ];
        });
    });
}

/**
A rule that the head adds widens no rule of the base, so its name does not count as a new import of the rules below
it. A base rule that owns no tracked file checks no import, so it goes with no reason.
*/
function listImportRuleWeakenings(base: Settings, head: Settings, tracked: string[]): Weakening[] {
    const file = SETTINGS_FILE;
    const rule = WEAKENING_RULES.importRule;
    const names = new Set(base.import_rule.map(({ name }) => name));
    const lookup = buildRuleLookup(base.import_rule);
    const owned = new Set(tracked.map((path) => lookup.findOwner(path)));
    return [
        ...base.import_rule.flatMap(({ name, paths }, baseIndex) => {
            const index = head.import_rule.findIndex((each) => each.name === name);
            const kept = head.import_rule[index];
            if (kept === undefined)
                return owned.has(baseIndex) ? [{ rule, file, change: `The import rule "${name}" goes` }] : [];
            // The first name is the rule itself. Compare only the names that can_import or the rules above give.
            const [, ...allowed] = listAllowedImportRules(base.import_rule, baseIndex);
            const [, ...reached] = listAllowedImportRules(head.import_rule, index);
            const imports = reached
                .filter((each) => names.has(each) && !allowed.includes(each))
                .map((name) => `"${name}"`);
            const added = kept.paths.filter((path) => !paths.includes(path));
            const importList = new Intl.ListFormat('en', { type: 'conjunction' }).format(imports);
            return [
                ...(imports.length > 0
                    ? [{ rule, file, change: `The import rule "${name}" may import ${importList}` }]
                    : []),
                ...(added.length > 0
                    ? [{ rule, file, change: `The import rule "${name}" covers ${added.join(', ')}` }]
                    : []),
            ];
        }),
        ...listScopeTablePairs(base, head).flatMap(({ scopePath, table, counterpart }) => {
            const kept = counterpart?.javascript?.import_boundaries ?? [];
            const removed = (table.javascript?.import_boundaries ?? []).filter((folder) => !kept.includes(folder));
            const place = scopePath === '' ? '' : ` in ${scopePath}`;
            return removed.length === 0
                ? []
                : [{ rule, file, change: `javascript.import_boundaries loses ${removed.join(', ')}${place}` }];
        }),
    ];
}

/**
List the keys of a shipped option table that the written option at its place leaves out or changes. An option that is
not a table replaces the whole shipped table.
*/
function listChangedOptionKeys(shippedTable: object, option: unknown): string[] {
    const keys = Object.keys(shippedTable);
    if (typeof option !== 'object' || option === null || Array.isArray(option) || option instanceof Date) return keys;
    return keys.filter((key) => !isDeepStrictEqual(Reflect.get(option, key), Reflect.get(shippedTable, key)));
}

function listMovedOptionKeys(shipped: unknown, options: readonly unknown[]): string[] {
    const shippedOptions = Array.isArray(shipped) ? shipped.slice(1) : [];
    return shippedOptions.flatMap((shippedOption: unknown, index) =>
        typeof shippedOption !== 'object' ||
        shippedOption === null ||
        Array.isArray(shippedOption) ||
        shippedOption instanceof Date
            ? []
            : listChangedOptionKeys(shippedOption, options[index]),
    );
}

/**
ESLint options of `gspot.toml` replace the shipped options of the rule. Options that the base holds unchanged are not
reported again.
*/
function listRuleOptionWeakenings(base: Settings, head: Settings): Weakening[] {
    return listScopeTablePairs(head, base).flatMap(({ scopePath, table, counterpart }) => {
        const previous = counterpart?.tools?.eslint?.rules;
        const place = scopePath === '' ? '' : ` in ${scopePath}`;
        const rules = table.tools?.eslint?.rules;
        return (rules === undefined ? [] : Object.entries(rules))
            .filter(([name, options]) => !isDeepStrictEqual(previous?.[name], options))
            .flatMap(([name, options]) => {
                const keys = listMovedOptionKeys(SHIPPED_ESLINT_RULES[name], options);
                return keys.length === 0
                    ? []
                    : [
                          {
                              rule: WEAKENING_RULES.ruleOptions,
                              file: SETTINGS_FILE,
                              change: `The options of ${name} in tools.eslint.rules leave out or change the shipped ${keys.join(', ')}${place}`,
                          },
                      ];
            });
    });
}

/**
Read the gspot.toml that the run compares with: the one of its base, or of HEAD when the run has none. With nothing to
compare, stop with a skip and not a pass. That happens when the revision lacks gspot.toml, or when the run has no base
and Git holds gspot.toml unchanged at HEAD.
*/
async function readBaseSettingsText({ root, cancelSignal, selection }: CheckSession): Promise<string> {
    const base = selection?.base;
    const commit = base ?? (await readHead(root, cancelSignal));
    if (commit === undefined)
        throw new CheckStop(
            'skipped',
            WEAKENING_ADDED_FILE_NOTE.replace('{revision}', () => base ?? 'HEAD'),
        );
    if (base === undefined) {
        const committed = await listCommittedPaths(root, [SETTINGS_FILE], commit, cancelSignal);
        if (committed.has(SETTINGS_FILE)) throw new CheckStop('skipped', WEAKENING_UNCHANGED_NOTE);
    }
    const texts = await readCommittedTexts(root, (path) => path === SETTINGS_FILE, commit, cancelSignal);
    const text = texts.get(SETTINGS_FILE);
    if (text === undefined)
        throw new CheckStop(
            'skipped',
            WEAKENING_ADDED_FILE_NOTE.replace('{revision}', () => base ?? 'HEAD'),
        );
    return text;
}

async function checkWeakenings(session: CheckSession): Promise<BuiltInCheckResult> {
    const { settings, repository } = session;
    // A base that gspot still refuses compares as the shipped defaults, so each weakening of the current file needs a
    // reason.
    const base = parseAcceptedSettings(await readBaseSettingsText(session));
    const tracked = repository.files.map(({ path }) => path);
    const weakenings = [
        ...listIgnoreWeakenings(base.ignore, settings.ignore),
        ...listConfigurationWeakenings(base, settings, tracked),
        ...listSwitchWeakenings(base, settings),
        ...listSettingMoves(base, settings),
        ...listImportRuleWeakenings(base, settings, tracked),
        ...listRuleOptionWeakenings(base, settings),
    ];
    return {
        files: tracked.includes(SETTINGS_FILE) ? [SETTINGS_FILE] : [],
        findings: weakenings
            .filter(({ reason }) => reason === undefined)
            .map(({ rule, file, change }) => ({
                file,
                rule,
                message: `${change}, with no reason.`,
                help: Object.hasOwn(WEAKENING_FIXES, rule)
                    ? WEAKENING_FIXES[rule as keyof typeof WEAKENING_FIXES]
                    : `Undo the change, or run \`${formatIgnoreCommand('ignore', { check: WEAKENINGS_CHECK, rule })}\`.`,
            })),
        notes: weakenings.flatMap(({ change, reason }) => (reason === undefined ? [] : [`${change}: ${reason}`])),
    };
}

export const GSPOT_WEAKENINGS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'gspot/weakenings': { check: checkWeakenings, explanations: WEAKENING_EXPLANATIONS },
};
