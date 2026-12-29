import { z } from 'zod';
import { findValueAt } from '#cli/system/tables.ts';
import { findSettingLine } from '#cli/settings/toml/text.ts';
import type { Setting, SettingsError } from '#cli/types/settings.ts';
import { formatUnknownSetting } from '#cli/settings/validation/keys.ts';
import type { KeyPath, TomlSyntax } from '#cli/types/parsers/formats.ts';
import { TRAILING_PERIOD, REASONED_TABLE_FORM, MISSING_REASON_MESSAGE } from '#cli/config/settings/validation.ts';
import { RECORD_PATHS_MESSAGE, NO_CHECK_PATHS_MESSAGE, SETTINGS_PAGE_SENTENCE } from '#cli/config/settings/file.ts';

import {
    findSchemaAt,
    RECORD_FIELDS,
    unwrapSetting,
    getSettingType,
    isRootOnlySetting,
    unwrapSchemaPipes,
} from '#cli/settings/lookup.ts';

function formatNumberAdvice(schema: z.ZodNumber): string {
    // Zod gives an integer schema the safeint format.
    const kind = schema.format === 'safeint' ? 'a whole number' : 'a number';
    // Zod gives the larger of the inclusive and the exclusive minimum, and each exclusive minimum of the settings sits on
    // a whole number schema.
    const { minValue } = schema;
    const minimum = String(minValue === null || schema.safeParse(minValue).success ? minValue : minValue + 1);
    // An integer without a maximum gets the largest safe integer as its maximum, and a number without one infinity.
    return schema.maxValue === null || schema.maxValue >= Number.MAX_SAFE_INTEGER
        ? `${kind} of ${minimum} or more`
        : `${kind} from ${minimum} to ${String(schema.maxValue)}`;
}

function formatValueAdvice(
    schema: z.ZodType | undefined,
    setting: Pick<Setting, 'type' | 'description'>,
    error: z.ZodError,
): string {
    const issue = error.issues.find((issue) => issue.code === 'invalid_value');
    if (issue !== undefined) return new Intl.ListFormat('en', { type: 'disjunction' }).format(issue.values.map(String));
    const inner = schema === undefined ? undefined : unwrapSetting(schema);
    if (inner instanceof z.ZodNumber) return formatNumberAdvice(inner);
    if (inner instanceof z.ZodBoolean) return 'true or false';
    const description = setting.description.replace(TRAILING_PERIOD, '');
    const detail = description === '' ? '' : `: ${description}`;
    return `a valid ${setting.type} value${detail}`;
}

function formatEmptyPath(issue: z.core.$ZodIssue, keyPath: KeyPath, syntax: TomlSyntax): SettingsError | undefined {
    const [record, , field] = keyPath;
    if (record === 'scope' && field === 'path' && findValueAt(syntax.value, keyPath) === '')
        return { keyPath, message: 'Write a folder path.' };
    if (record !== 'ignore' || field !== 'paths' || issue.code !== 'too_small') return undefined;
    const check = findValueAt(syntax.value, [...keyPath.slice(0, -1), 'check']);
    const message =
        typeof check === 'string'
            ? `paths = [] matches no path. Leave out paths to ignore ${check} everywhere, or list the paths.`
            : NO_CHECK_PATHS_MESSAGE;
    return { keyPath, message };
}

function listSchemaKeys(keyPath: KeyPath): string[] {
    const schema = findSchemaAt(keyPath);
    const table = schema === undefined ? undefined : unwrapSetting(schema);
    const [record, , ...scopeFields] = keyPath;
    const fields = record === 'scope' ? scopeFields : keyPath;
    const prefix = fields.filter((segment) => typeof segment === 'string').join('.');
    return table instanceof z.ZodObject
        ? Object.keys(table.shape).map((key) => (prefix === '' ? key : `${prefix}.${key}`))
        : [];
}

function formatUnknownKey(keyPath: KeyPath, key: string): string {
    const [record, , ...scopeFields] = keyPath;
    const settingPath = (record === 'scope' ? scopeFields : keyPath).filter((segment) => typeof segment === 'string');
    const name = [...settingPath, key].join('.');
    if (record === 'scope') {
        const recordName = [...scopeFields, key].map(String).join('.');
        const fields = RECORD_FIELDS.get(recordName);
        if (fields !== undefined) {
            const paths = fields.includes('paths') ? RECORD_PATHS_MESSAGE : '';
            return `Write [[${recordName}]] at the root.${paths}`;
        }
        if (isRootOnlySetting(name)) return `Write ${name} at the root.`;
    }
    // The only union that holds a table is the { value, reason } form of a setting with a reason.
    const schema = findSchemaAt(keyPath);
    if (schema !== undefined && unwrapSchemaPipes(schema) instanceof z.ZodUnion)
        return `There is no setting called ${name}. ${REASONED_TABLE_FORM.replace('{setting}', () => settingPath.join('.'))}`;
    const schemaKeys = listSchemaKeys(keyPath);
    return formatUnknownSetting(name, { available: schemaKeys, offered: new Set(schemaKeys) });
}

function formatFileValueError(schema: z.ZodType | undefined, issue: z.core.$ZodIssue, value: unknown): string {
    if (schema === undefined || issue.message === MISSING_REASON_MESSAGE) return issue.message;
    const validation = schema.safeParse(value);
    if (validation.success) return issue.message;
    const inner = unwrapSetting(schema);
    const setting = {
        name: issue.path.map(String).join('.'),
        type: getSettingType(schema).type,
        description: schema.description ?? inner.description ?? '',
    };
    return formatSettingValueError(value === undefined ? 'undefined' : JSON.stringify(value), setting, {
        schema,
        error: validation.error,
    });
}

export function formatSettingValueError(
    value: string,
    setting: Pick<Setting, 'name' | 'type' | 'description'>,
    validation: { schema: z.ZodType | undefined; error: z.ZodError },
): string {
    const { schema, error } = validation;
    const advice = formatValueAdvice(schema, setting, error);
    const refinement = error.issues.find((issue) => issue.code === 'custom' || issue.code === 'invalid_format');
    const guidance =
        refinement === undefined || refinement.message.startsWith('Invalid ') ? `Use ${advice}.` : refinement.message;
    return `The value ${value} is not valid for ${setting.name}. ${guidance}`;
}

/**
Format each error with the line of the key it names. An error that names a table with no header of its own, such as
the path of a record list, takes the first line inside that table.
*/
export function formatSettingsErrors(errors: readonly SettingsError[], syntax: TomlSyntax, file: string): string {
    const lines = errors.map(
        (error) =>
            `${file}:${String(findSettingLine(syntax, error.keyPath))}: ${error.keyPath.map(String).join('.')}: ${error.message}`,
    );
    return [...lines, SETTINGS_PAGE_SENTENCE].join('\n');
}

export function formatSettingsIssue(issue: z.core.$ZodIssue, syntax: TomlSyntax): SettingsError[] {
    const branches = issue.code === 'invalid_union' ? issue.errors : [];
    const reasonedValueErrors = branches.find((errors) =>
        errors.some((child) => child.path[0] === 'value' || child.path[0] === 'reason'),
    );
    const keyPath = issue.path.filter((segment): segment is KeyPath[number] => typeof segment !== 'symbol');
    if (reasonedValueErrors !== undefined)
        return reasonedValueErrors.flatMap((child) => {
            const [key] = child.path;
            if (typeof key !== 'string' || findValueAt(syntax.value, [...keyPath, key]) !== undefined)
                return formatSettingsIssue({ ...child, path: [...issue.path, ...child.path] }, syntax);
            const [record, , ...scopeFields] = keyPath;
            const setting = (record === 'scope' ? scopeFields : keyPath)
                .filter((segment) => typeof segment === 'string')
                .join('.');
            const form = REASONED_TABLE_FORM.replace('{setting}', () => setting);
            return [{ keyPath, message: `${setting} needs a ${key}. ${form}` }];
        });
    if (issue.code === 'invalid_key')
        return issue.issues.flatMap((child) =>
            formatSettingsIssue({ ...child, path: [...issue.path, ...child.path] }, syntax),
        );
    const emptyPath = formatEmptyPath(issue, keyPath, syntax);
    if (emptyPath !== undefined) return [emptyPath];
    if (issue.code === 'unrecognized_keys')
        return issue.keys.map((key) => ({ keyPath: [...keyPath, key], message: formatUnknownKey(keyPath, key) }));
    const message = formatFileValueError(findSchemaAt(keyPath), issue, findValueAt(syntax.value, keyPath));
    return [{ keyPath, message }];
}
