import type { Session } from '#cli/types/tools.ts';
import type { Setting } from '#cli/types/settings.ts';
import { buildSettings } from '#cli/settings/parse.ts';
import { CODE_MARK } from '#cli/config/commands/help.ts';
import { UNQUOTED_ARGUMENT } from '#cli/config/system.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { ROOT_SCOPE_MARK } from '#cli/config/repository/setup.ts';
import { isWeakening } from '#cli/settings/validation/reasons.ts';
import { buildAvailableSettings } from '#cli/settings/available.ts';
import { scopeSchema, settingsSchema } from '#cli/schemas/settings/file.ts';
import { formatUnreadNote, listSettingReaders } from '#cli/engine/plan/skips.ts';
import { findSchemaAt, RECORD_FIELDS, findNamingParent } from '#cli/settings/lookup.ts';
import type { Explanation, SettingScope, ExplainedSetting } from '#cli/types/commands.ts';
import { findSetting, getSettingValue, findSettingDefault, formatSettingSource } from '#cli/settings/values/inherit.ts';

import {
    NOT_SET,
    REASON_HELP,
    REASON_OPTION_TEXT,
    SHIPPED_VALUES_LINE,
    REQUIRED_REASON_TEXT,
} from '#cli/config/commands/lookup.ts';

function formatSettingScope(key: string, setting: Setting, scopeSetting: SettingScope): string[] {
    const { scopePath, shipped, inherited } = scopeSetting;
    const shown =
        inherited?.value === undefined
            ? NOT_SET
            : `${JSON.stringify(inherited.value)} (from ${formatSettingSource(inherited.origin, inherited.writtenAs)})`;
    return [
        '',
        `Scope: ${scopePath === '' ? ROOT_SCOPE_MARK : scopePath}`,
        `Shipped default: ${shipped === undefined ? NOT_SET : JSON.stringify(shipped)}`,
        `Current value: ${shown}`,
        ...(scopeSetting.readBy.length === 0 ? [] : [`Read by: ${scopeSetting.readBy.join(', ')}`]),
        ...formatChangeLines(key, setting, scopeSetting),
    ];
}

function formatReasonLines(setting: Setting, { shipped, inherited }: SettingScope): string[] {
    const value = inherited?.value;
    const isLoose = value !== undefined && isWeakening(setting, value, shipped);
    return [
        ...(isLoose ? [REASON_HELP] : []),
        ...(inherited?.reason === undefined ? [] : [`Reason on record: ${inherited.reason}`]),
    ];
}

function formatReasonOption(setting: Setting): string {
    if (setting.reason_values === true) return REQUIRED_REASON_TEXT;
    return setting.reason_for === undefined ? '' : REASON_OPTION_TEXT;
}

function formatChangeLines(key: string, setting: Setting, scopeSetting: SettingScope): string[] {
    if (Object.hasOwn(RECORD_FIELDS, key))
        return [`Change it: write [[${key}]] records by hand in gspot.toml, then run gspot install.`];
    const parent = findNamingParent(key);
    if (parent !== undefined) return [`Change it: gspot set ${parent}`];
    const { scopePath } = scopeSetting;
    let target = '';
    if (scopePath !== '') {
        const quotedScope = UNQUOTED_ARGUMENT.test(scopePath) ? scopePath : `'${scopePath.replaceAll("'", "'\"'\"'")}'`;
        target = ` --scope ${quotedScope}`;
    }
    const quotedKey = UNQUOTED_ARGUMENT.test(key) ? key : `'${key.replaceAll("'", "'\"'\"'")}'`;
    return [
        ...formatReasonLines(setting, scopeSetting),
        `Change it: gspot set ${quotedKey} <value>${target}${formatReasonOption(setting)}`,
        `Back to the default: gspot unset ${quotedKey}${target}`,
    ];
}

function readShippedSetting(key: string): ExplainedSetting | undefined {
    const settings = buildSettings(settingsSchema.parse({}), {});
    const available = buildAvailableSettings(readConfigurations().values().toArray(), settings.level);
    const match = findSetting(available, key);
    if (match === undefined) return undefined;
    const shipped = findSettingDefault(available, settings, match, '')?.value;
    const scopeSetting = { scopePath: '', shipped, inherited: undefined, readBy: [] };
    const owners = findSchemaAt(key.split('.'))?.meta()?.configurations;
    const ownership =
        owners === undefined
            ? []
            : [`Configurations: ${new Intl.ListFormat('en', { type: 'conjunction' }).format(owners)}`];
    return {
        setting: match.setting,
        scopes: [{ scope: '', default: shipped }],
        text: [
            key,
            '',
            match.setting.description.replaceAll(CODE_MARK, ''),
            ...ownership,
            SHIPPED_VALUES_LINE,
            ...formatSettingScope(key, match.setting, scopeSetting),
            '',
        ].join('\n'),
    };
}

function findSessionSetting(session: Session, key: string): ExplainedSetting | undefined {
    const { settings } = session;
    const isRootOnly = findSchemaAt(key.split('.'), scopeSchema) === undefined;
    const scopes = session.scopes.flatMap((scope) => {
        const match = findSetting(scope.availableSettings, key);
        if (match === undefined || (isRootOnly && scope.path !== '')) return [];
        return [
            {
                scopePath: scope.path,
                setting: match.setting,
                readBy: listSettingReaders(settings, scope, key).map((reader) =>
                    reader.note === undefined ? reader.check : `${reader.check} (${reader.note})`,
                ),
                inherited: getSettingValue(scope.availableSettings, settings, key, scope.path),
                shipped: findSettingDefault(scope.availableSettings, settings, match, scope.path)?.value,
            },
        ];
    });
    const first = scopes[0];
    if (first === undefined) return undefined;
    const firstScope = session.scopes.find((scope) => scope.path === first.scopePath);
    const unread = firstScope === undefined ? undefined : formatUnreadNote(settings, firstScope, key);
    const lines = [
        key,
        '',
        first.setting.description.replaceAll(CODE_MARK, ''),
        ...(unread === undefined ? [] : [unread]),
        ...(first.setting.reason_for === undefined ? [] : ['', `Reason: needed for ${first.setting.reason_for}`]),
        ...scopes.flatMap((each) => formatSettingScope(key, first.setting, each)),
    ];
    return {
        setting: first.setting,
        text: `${lines.join('\n')}\n`,
        scopes: scopes.map(({ scopePath, shipped, inherited, readBy }) => ({
            scope: scopePath,
            default: shipped,
            value: inherited?.value,
            source: inherited?.origin,
            ...(readBy.length > 0 && { readBy }),
            reason: inherited?.reason,
        })),
    };
}

export function buildSettingExplanation(session: Session | undefined, key: string): Explanation | undefined {
    const explained = session === undefined ? readShippedSetting(key) : findSessionSetting(session, key);
    if (explained === undefined) return undefined;
    const { setting, text: explanation, scopes } = explained;
    return {
        kind: 'setting',
        subject: key,
        text: explanation,
        facts: {
            setting: key,
            type: setting.type,
            description: setting.description,
            default: setting.default ?? null,
            defaultAll: setting.default_all ?? null,
            languageDefaults: setting.language_defaults ?? null,
            reasonFor: setting.reason_for ?? null,
            scopes,
        },
    };
}
