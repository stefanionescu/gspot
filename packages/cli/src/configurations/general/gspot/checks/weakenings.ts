import { isDeepStrictEqual } from 'node:util';
import { isTable } from '#cli/system/tables.ts';
import { LEVELS } from '#cli/config/manifests.ts';
import { CheckStop } from '#cli/system/errors.ts';
import { isInFolder } from '#cli/system/paths.ts';
import { formatIgnoreCommand } from '#cli/settings/ignores.ts';
import { parseAcceptedSettings } from '#cli/settings/parse.ts';
import { SETTINGS_FILE } from '#cli/config/repository/files.ts';
import { WEAKENINGS_CHECK } from '#cli/config/settings/file.ts';
import { listWrittenKeys } from '#cli/settings/values/written.ts';
import { buildAvailableSettings } from '#cli/settings/available.ts';
import type { Weakening } from '#cli/types/configurations/general.ts';
import { isWeakening, getSettingValue } from '#cli/settings/values/inherit.ts';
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
    WEAKENING_TARGETS,
    SHIPPED_ESLINT_RULES,
    WEAKENING_LOCAL_NOTE,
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
        if (kept === undefined && tracked.every((path) => !isInFolder(path, scopePath))) return [];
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
        const baseSettings = buildAvailableSettings(selectConfigurationsForScope(base, scopePath), base.level);
        const keys = new Set([...listWrittenKeys(table, available), ...listWrittenKeys(previous, baseSettings)]);
        const place = scopePath === '' ? '' : ` in ${scopePath}`;
        return [...keys].flatMap((key) => {
            const moved = getSettingValue(available, head, key, scopePath);
            const before = getSettingValue(baseSettings, base, key, scopePath);
            if (
                moved === undefined ||
                before === undefined ||
                isDeepStrictEqual(before.value, moved.value) ||
                !isWeakening(moved.setting, moved.value, before.value)
            )
                return [];
            const from = JSON.stringify(before.value);
            const to = JSON.stringify(moved.value);
            const fingerprint = `setting:${encodeURIComponent(scopePath || '.')}/${key}:${encodeURIComponent(from)}->${encodeURIComponent(to)}`;
            return [
                {
                    rule: WEAKENING_RULES.setting,
                    file: SETTINGS_FILE,
                    fingerprint,
                    change: `${key} moves from ${from} to ${to}${place}`,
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
            const target = `${rule}:${encodeURIComponent(name)}`;
            if (kept === undefined)
                return owned.has(baseIndex)
                    ? [{ rule, file, fingerprint: `${target}:removed`, change: `The import rule "${name}" goes` }]
                    : [];
            // The first name is the rule itself. Compare only the names that can_import or the rules above give.
            const [, ...allowed] = listAllowedImportRules(base.import_rule, baseIndex);
            const [, ...reached] = listAllowedImportRules(head.import_rule, index);
            const imports = reached.filter((each) => names.has(each) && !allowed.includes(each));
            const added = kept.paths.filter((path) => !paths.includes(path));
            return [
                ...imports.map((each) => ({
                    rule,
                    file,
                    fingerprint: `${target}->${encodeURIComponent(each)}`,
                    change: `The import rule "${name}" may import "${each}"`,
                })),
                ...added.map((path) => ({
                    rule,
                    file,
                    fingerprint: `${target}:path:${encodeURIComponent(path)}`,
                    change: `The import rule "${name}" covers ${path}`,
                })),
            ];
        }),
        ...listScopeTablePairs(base, head).flatMap(({ scopePath, table, counterpart }) => {
            const kept = counterpart?.javascript?.import_boundaries ?? [];
            const removed = (table.javascript?.import_boundaries ?? []).filter((folder) => !kept.includes(folder));
            const place = scopePath === '' ? '' : ` in ${scopePath}`;
            return removed.map((folder) => ({
                rule,
                file,
                fingerprint: `${rule}:${encodeURIComponent(scopePath || '.')}:boundary:${encodeURIComponent(folder)}`,
                change: `javascript.import_boundaries loses ${folder}${place}`,
            }));
        }),
    ];
}

/**
List the keys of a shipped option table that the written option at its place leaves out or changes. An option that is
not a table replaces the whole shipped table.
*/
function listChangedOptionKeys(shippedTable: object, option: unknown): string[] {
    const keys = Object.keys(shippedTable);
    if (!isTable(option)) return keys;
    return keys.filter((key) => !isDeepStrictEqual(Reflect.get(option, key), Reflect.get(shippedTable, key)));
}

function listMovedOptionKeys(shipped: unknown, options: readonly unknown[]): string[] {
    const shippedOptions = Array.isArray(shipped) ? shipped.slice(1) : [];
    return shippedOptions.flatMap((shippedOption: unknown, index) =>
        isTable(shippedOption) ? listChangedOptionKeys(shippedOption, options[index]) : [],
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

async function assertSettingsChanged({ root, cancelSignal, selection }: CheckSession, commit: string): Promise<void> {
    const committed = await listCommittedPaths(root, [SETTINGS_FILE], commit, cancelSignal);
    if (!committed.has(SETTINGS_FILE)) return;
    const isLocal = selection === undefined || (selection.content === 'working-tree' && selection.shallow !== true);
    throw new CheckStop('skipped', isLocal ? WEAKENING_LOCAL_NOTE : WEAKENING_UNCHANGED_NOTE);
}

// A missing base leaves no pair of files to compare.
async function readBaseSettingsText(session: CheckSession): Promise<string> {
    const { root, cancelSignal, selection } = session;
    const base = selection?.base;
    const commit = base ?? (await readHead(root, cancelSignal));
    if (commit !== undefined) {
        if (base === undefined) await assertSettingsChanged(session, commit);
        const texts = await readCommittedTexts(root, (path) => path === SETTINGS_FILE, commit, cancelSignal);
        const text = texts.get(SETTINGS_FILE);
        if (text !== undefined) return text;
    }
    throw new CheckStop(
        'skipped',
        WEAKENING_ADDED_FILE_NOTE.replace('{revision}', () => base ?? 'HEAD'),
    );
}

function formatWeakeningHelp(rule: string, fingerprint: string | undefined): string {
    if (fingerprint === undefined && Object.hasOwn(WEAKENING_FIXES, rule))
        return WEAKENING_FIXES[rule as keyof typeof WEAKENING_FIXES];
    const command = formatIgnoreCommand('ignore', { check: WEAKENINGS_CHECK, rule: fingerprint ?? rule });
    return `Undo the change or run \`${command}\`.`;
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
            .map(({ rule, file, change, fingerprint }) => ({
                ...(fingerprint !== undefined && { fingerprint }),
                file,
                rule,
                message: `${change}, with no reason.`,
                help: formatWeakeningHelp(rule, fingerprint),
            })),
        notes: weakenings.flatMap(({ change, reason }) => (reason === undefined ? [] : [`${change}: ${reason}`])),
    };
}

export const GSPOT_WEAKENINGS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'gspot/weakenings': {
        check: checkWeakenings,
        explanations: WEAKENING_EXPLANATIONS,
        changeTargets: WEAKENING_TARGETS,
    },
};
