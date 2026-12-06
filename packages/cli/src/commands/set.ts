import { getRequired } from '#cli/system/maps.ts';
import { GspotError } from '#cli/system/errors.ts';
import type { Check } from '#cli/types/manifests.ts';
import type { CheckCode } from '#cli/types/engine.ts';
import { setSetting } from '#cli/settings/toml/edit.ts';
import type { CommandResult } from '#cli/types/system.ts';
import { findNamingParent } from '#cli/settings/lookup.ts';
import { parseSettingValue } from '#cli/settings/parse.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { RULE_TABLES } from '#cli/config/settings/tables.ts';
import { CHECK_CODE } from '#cli/configurations/registry.ts';
import { formatUnreadNote } from '#cli/engine/plan/skips.ts';
import { formatIgnoreCommand } from '#cli/settings/ignores.ts';
import { WEAKENINGS_CHECK } from '#cli/config/settings/file.ts';
import { readListedRuleExplanation } from '#cli/engine/rules.ts';
import { joinSettingPaths } from '#cli/settings/values/paths.ts';
import { isSettingEmpty } from '#cli/settings/values/written.ts';
import { shipped, listChecksById } from '#cli/manifests/checks.ts';
import { checkGeneratorOutputs } from '#cli/configurations/generator-outputs.ts';
import { isWeakening, validateReason } from '#cli/settings/validation/reasons.ts';
import { GENERATOR_OUTPUT_EXPLANATIONS } from '#cli/config/configurations/shared.ts';
import type { Setting, TomlTable, InheritedSetting, ParsedSettingValue } from '#cli/types/settings.ts';
import { writeSettingsEdit, selectSettingToEdit, readSettingsEditContext } from '#cli/commands/edits.ts';
import { getSettingValue, findSettingDefault, formatSettingSource } from '#cli/settings/values/inherit.ts';
import { SCOPE_OPTION, REASON_OPTION, VALUES_ARGUMENT, SETTING_ARGUMENT } from '#cli/config/commands/help.ts';
import { REASON_IGNORE_RULES, ENTRY_REASON_MESSAGE, PREVIOUS_VALUE_LENGTH } from '#cli/config/commands/edits.ts';

import type {
    SetOptions,
    ReasonFlags,
    CommandDefinition,
    SettingsEditContext,
    SettingReasonContext,
} from '#cli/types/commands.ts';

function formatMissingReason({ options, change, previous }: SettingReasonContext): string {
    const { key } = options;
    if (change.type === 'list' && previous?.reason !== undefined)
        return `${key} already has the reason ${JSON.stringify(previous.reason)}. Pass --reason with a reason that covers every item.`;
    return `${JSON.stringify(change.value)} is weaker than the shipped default of ${key}, so it needs a reason. Add --reason "<why>".`;
}

function assertReason(context: SettingReasonContext): void {
    const { options, setting, joined, shippedDefault } = context;
    if (setting.reason_values === true) return;
    if (options.reason === undefined) {
        if (isWeakening(setting, joined, shippedDefault))
            throw new GspotError('arguments', formatMissingReason(context));
        return;
    }
    if (setting.reasoned === true) return;
    const rule = REASON_IGNORE_RULES[options.key];
    const ignore =
        rule === undefined ? '' : `, then ${formatIgnoreCommand('ignore', { check: WEAKENINGS_CHECK, rule })}`;
    throw new GspotError('arguments', `${options.key} holds no reason. Run the command without --reason${ignore}.`);
}

function formatPreviousValue(previous: InheritedSetting | undefined): string {
    if (previous?.value === undefined) return '';
    const text = JSON.stringify(previous.value);
    const shown = text.length > PREVIOUS_VALUE_LENGTH ? `${text.slice(0, PREVIOUS_VALUE_LENGTH)}...` : text;
    return `  (was ${shown} from ${formatSettingSource(previous.origin, previous.writtenAs)})`;
}

function formatSettingChange(
    change: ParsedSettingValue,
    context: {
        setting: Setting;
        options: SetOptions;
        scopePath: string;
        previous: InheritedSetting | undefined;
    },
): string {
    const { setting, options, scopePath, previous } = context;
    const displayKey = options.key;
    const where = scopePath === '' ? '' : ` in scope ${scopePath}`;
    const was = formatPreviousValue(previous);
    if (setting.reason_values === true) {
        const names = new Intl.ListFormat('en', { type: 'conjunction' }).format(options.values);
        return `Added ${names} to ${displayKey}${where}.${was}`;
    }
    const reason = options.reason === undefined ? '' : `  # ${options.reason}`;
    return `Set ${displayKey} to ${JSON.stringify(change.value)}${where}.${reason}${was}`;
}

function buildSettingChange(
    edit: SettingsEditContext,
    options: SetOptions,
): { setting: Setting; change: ParsedSettingValue; summary: string; notes: string[] } {
    const { settings } = edit;
    const { availableSettings, match, scope } = selectSettingToEdit(edit, options.key);
    const setting = match.setting;
    const parent = findNamingParent(options.key);
    if (parent !== undefined)
        throw new GspotError(
            'arguments',
            `${options.key} takes its value from ${parent}. Run gspot set ${parent} <value>.`,
        );
    if (setting.reason_values === true && options.reason === undefined)
        throw new GspotError(
            'arguments',
            ENTRY_REASON_MESSAGE.replace('{key}', () => options.key),
        );
    const change: ParsedSettingValue =
        setting.reason_values === true
            ? { type: 'scalar', value: Object.fromEntries(options.values.map((name) => [name, options.reason])) }
            : parseSettingValue(options.values, setting);
    const previous = getSettingValue(availableSettings, settings, options.key, edit.scopePath);
    const shippedDefault = findSettingDefault(availableSettings, settings, match, edit.scopePath)?.value;
    const joined = joinSettingPaths(options.key, change.value, edit.scopePath);
    assertReason({ options, setting, change, joined, previous, shippedDefault });
    const unread = formatUnreadNote(settings, scope, options.key);
    const notes = unread === undefined ? [] : [unread];
    const summary = formatSettingChange(change, { setting, options, scopePath: edit.scopePath, previous });
    return { setting, change, summary, notes };
}

function findToolRulesCheck(edit: SettingsEditContext, key: string, change: ParsedSettingValue): Check | undefined {
    const ruleTable = Object.entries(RULE_TABLES).find(([tool]) => key === `tools.${tool}.rules`);
    if (
        ruleTable === undefined ||
        typeof change.value !== 'object' ||
        change.value === null ||
        Array.isArray(change.value) ||
        change.value instanceof Date
    )
        return undefined;
    const [tool, { check }] = ruleTable;
    const plugins = `tools.${tool}.plugins`;
    if (edit.session.scopes.some(({ settings }) => !isSettingEmpty(settings.valuesByKey[plugins]))) return undefined;
    shipped.checks ??= listChecksById(readConfigurations().values());
    return getRequired(shipped.checks, check, 'check').check;
}

async function assertLintRules(edit: SettingsEditContext, key: string, change: ParsedSettingValue): Promise<void> {
    const check = findToolRulesCheck(edit, key, change);
    if (check === undefined) return;
    const { session } = edit;
    const code: CheckCode | undefined =
        CHECK_CODE[check.id] ??
        (check.generator_outputs === undefined
            ? undefined
            : { check: checkGeneratorOutputs, explanations: GENERATOR_OUTPUT_EXPLANATIONS });
    for (const rule of Object.keys(change.value as TomlTable))
        await readListedRuleExplanation(session.root, { check, code }, rule, session);
}

async function runSetCommand(options: SetOptions): Promise<CommandResult> {
    const edit = await readSettingsEditContext(options);
    const { scopeTable } = edit;
    const { setting, change, summary, notes } = buildSettingChange(edit, options);
    await assertLintRules(edit, options.key, change);
    setSetting(scopeTable, change, setting, options);
    return await writeSettingsEdit(edit, { summary, notes });
}

export const SET_COMMAND: CommandDefinition<[string, string[]], ReasonFlags, Omit<SetOptions, 'root'>> = {
    name: 'set',
    arguments: [{ term: SETTING_ARGUMENT }, { term: VALUES_ARGUMENT }],
    options: [{ flags: REASON_OPTION }, { flags: SCOPE_OPTION }],
    checksPin: true,
    dashValues: true,
    parse: ({ arguments: commandArguments, flags: { reason, scope: scopePath }, cwd }) => {
        const [key, values] = commandArguments;
        const invalid = reason === undefined ? undefined : validateReason(`gspot set ${key} --reason`, reason);
        if (invalid !== undefined) throw new GspotError('arguments', invalid);
        return { cwd, key, values, reason, scopePath };
    },
    run: runSetCommand,
};
