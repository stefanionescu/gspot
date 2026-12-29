import type { z } from 'zod';
import { isTable } from '#cli/system/tables.ts';
import { WHITESPACE_RUN } from '#cli/config/system.ts';
import { findChildSchema } from '#cli/settings/lookup.ts';
import type { KeyPath } from '#cli/types/parsers/formats.ts';
import { getSettingValue } from '#cli/settings/values/inherit.ts';
import type { Settings, SettingsError, AvailableSettings } from '#cli/types/settings.ts';

import {
    EMPTY_REASON,
    REASON_WORDS_MIN,
    ADD_REASON_MESSAGE,
    SWIFT_TARGET_MESSAGE,
    COVERAGE_LINES_SETTING,
    REMOVED_CONFIGURATIONS,
    REMOVAL_REASON_SUGGESTION,
} from '#cli/config/settings/validation.ts';

function validateReasonValue(
    reason: unknown,
    settingPath: KeyPath,
    suggestion?: string,
    keyPath: KeyPath = settingPath,
): SettingsError[] {
    const written = typeof reason === 'string' ? reason : undefined;
    const message = validateReason(settingPath.map(String).join('.'), written, suggestion);
    return message === undefined ? [] : [{ keyPath, message }];
}

function validateReasonTable(table: unknown, keyPath: KeyPath): SettingsError[] {
    if (!isTable(table)) return [];
    const suggestion = keyPath.at(-1) === REMOVED_CONFIGURATIONS ? REMOVAL_REASON_SUGGESTION : undefined;
    return Object.entries(table).flatMap(([name, reason]) =>
        validateReasonValue(reason, [...keyPath, name], suggestion),
    );
}

function validateFieldReasons({
    field,
    key,
    child,
    keyPath,
}: {
    field: z.ZodType | undefined;
    key: string;
    child: unknown;
    keyPath: KeyPath;
}): SettingsError[] {
    if (field === undefined) return [];
    if (key === 'reason') return validateReasonValue(child, keyPath, undefined, [...keyPath, key]);
    return key === REMOVED_CONFIGURATIONS || field.meta()?.reason_values === true
        ? validateReasonTable(child, [...keyPath, key])
        : validateSettingReasons(field, child, [...keyPath, key]);
}

export function validateSettingReasons(
    schema: z.ZodType | undefined,
    value: unknown,
    keyPath: KeyPath,
): SettingsError[] {
    if (Array.isArray(value))
        return value.flatMap((element, index) =>
            validateSettingReasons(findChildSchema(schema, index), element, [...keyPath, index]),
        );
    if (!isTable(value)) return [];
    return Object.entries(value).flatMap(([key, child]) =>
        validateFieldReasons({ field: findChildSchema(schema, key), key, child, keyPath }),
    );
}

export function validateReason(
    where: string,
    reason: string | undefined,
    suggestion = ADD_REASON_MESSAGE,
): string | undefined {
    if (reason === undefined) return `${where} needs a reason. ${suggestion}`;
    if (isReasonAccepted(reason)) return undefined;
    const refused = reason.trim() === '' ? EMPTY_REASON : `"${reason}"`;
    return `${where} needs a reason of two or more words that says why: ${refused} is refused.`;
}

export function isReasonAccepted(reason: string | undefined): boolean {
    if (reason === undefined) return false;
    const trimmed = reason.trim();
    return trimmed.split(WHITESPACE_RUN).filter((word) => word !== '').length >= REASON_WORDS_MIN;
}

export function validateSwiftTargets(settings: Settings, availableSettings: AvailableSettings): SettingsError[] {
    const coverageLines = getSettingValue(availableSettings, settings, COVERAGE_LINES_SETTING, '')?.value;
    return (settings.coverage?.swift_target ?? [])
        .map((target, index) => ({ target, index }))
        .filter(
            ({ target }) =>
                typeof coverageLines === 'number' &&
                target.min_line_percent < coverageLines &&
                target.reason === undefined,
        )
        .map(({ index }) => ({
            keyPath: ['coverage', 'swift_target', index, 'reason'],
            message: SWIFT_TARGET_MESSAGE,
        }));
}
