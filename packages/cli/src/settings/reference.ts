import { z } from 'zod';
import { isDeepStrictEqual } from 'node:util';
import { DOCS_PATHS } from '#cli/config/manifests.ts';
import { compareText } from '#cli/system/text/order.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import type { Configuration } from '#cli/types/manifests.ts';
import { SETTINGS_FILE } from '#cli/config/repository/files.ts';
import { shipped, listChecksById } from '#cli/manifests/checks.ts';
import { SHIPPED_DEFAULT_OWNER } from '#cli/config/settings/values.ts';
import { scopeSchema, settingsSchema } from '#cli/schemas/settings/file.ts';
import { ROOT_SETTINGS, SETTINGS_BY_CONFIGURATION } from '#cli/settings/available.ts';
import { findSchemaAt, unwrapSetting, unwrapSchemaPipes } from '#cli/settings/lookup.ts';
import type { SettingVariant, SettingReference, AcceptedSettingValues } from '#cli/types/settings.ts';

import {
    HIDDEN_FACT_KEYS,
    SCHEMA_DESCRIPTION,
    JSON_SCHEMA_DIALECT,
    SETTING_NAME_PLACEHOLDER,
} from '#cli/config/settings/file.ts';

function buildAcceptedAlternatives(schema: z.ZodUnion): AcceptedSettingValues {
    const alternatives = schema.options.map((option) => buildAcceptedValues(option as z.ZodType));
    const hasOnlyChoices = alternatives.every((option) => option.choices.length > 0);
    return hasOnlyChoices
        ? { types: [], choices: alternatives.flatMap((option) => option.choices), alternatives: [] }
        : { types: [], choices: [], alternatives };
}

function buildAcceptedValues(schema: z.ZodType): AcceptedSettingValues {
    const inner = unwrapSchemaPipes(schema);
    const description = schema.description;
    if (inner instanceof z.ZodLiteral)
        return { types: [], choices: [...inner.values].map((value) => ({ value, description })), alternatives: [] };
    if (inner instanceof z.ZodEnum)
        return {
            types: [],
            choices: Object.values(inner.enum).map((value) => ({ value, description: undefined })),
            alternatives: [],
        };
    if (inner instanceof z.ZodUnion) return buildAcceptedAlternatives(inner);
    const type = inner instanceof z.ZodNumber && inner.format?.includes('int') === true ? 'integer' : inner.type;
    return { types: [type === 'record' ? 'object' : type], choices: [], alternatives: [] };
}

function childSchemas(schema: z.ZodType): Array<[string, z.ZodType]> {
    let inner = unwrapSetting(schema);
    if (inner instanceof z.ZodArray) inner = unwrapSetting(inner.element as z.ZodType);
    if (inner instanceof z.ZodObject) return Object.entries<z.ZodType>(inner.shape);
    return inner instanceof z.ZodRecord && unwrapSetting(inner.valueType as z.ZodType) instanceof z.ZodObject
        ? [[SETTING_NAME_PLACEHOLDER, inner.valueType as z.ZodType]]
        : [];
}

function listSettingVariants(configurations: Configuration[]): SettingVariant[] {
    const variants: SettingVariant[] = [];
    const ownedSettings = [
        ...ROOT_SETTINGS.map((setting) => ({ setting, owner: SHIPPED_DEFAULT_OWNER })),
        ...configurations.flatMap((configuration) =>
            (SETTINGS_BY_CONFIGURATION.get(configuration.name) ?? []).map((setting) => ({
                setting,
                owner: configuration.name,
            })),
        ),
    ];
    for (const { setting, owner } of ownedSettings) {
        const variant = variants.find(
            (each) =>
                each.setting.name === setting.name &&
                isDeepStrictEqual(
                    [each.setting.default, each.setting.default_all],
                    [setting.default, setting.default_all],
                ),
        );
        if (variant === undefined) variants.push({ setting, owners: [owner] });
        else if (!variant.owners.includes(owner)) variant.owners.push(owner);
    }
    return variants.toSorted((left, right) => compareText(left.setting.name, right.setting.name));
}

function buildSettingNode(key: string, schema: z.ZodType, variants: SettingVariant[]): SettingReference {
    const inner = unwrapSchemaPipes(schema);
    const metadata = { ...inner.meta(), ...schema.meta() };
    const isReasoned = metadata.reasoned === true;
    const children = isReasoned
        ? []
        : childSchemas(schema).map(([name, child]) => buildSettingNode(`${key}.${name}`, child, variants));
    const scope = findSchemaAt(key.split('.'), scopeSchema);
    const defaultValue = schema.safeParse(undefined);
    let kind: SettingReference['kind'] = inner instanceof z.ZodArray ? 'record' : 'table';
    if (children.length === 0) kind = 'value';
    return {
        key,
        name: key.slice(key.lastIndexOf('.') + 1),
        kind,
        required: !defaultValue.success,
        description: schema.description ?? inner.description,
        default: defaultValue.data,
        reasoned: isReasoned,
        variantOf: metadata.variantOf,
        rootOnly: scope === undefined,
        scopeKeys: scope === undefined ? [] : childSchemas(scope).map(([name]) => name),
        accepted: buildAcceptedValues(schema),
        variants: variants.filter(({ setting }) => setting.name === key),
        children,
    };
}

/**
Copy the examples of a setting into its converted schema. A configuration name may only be a shipped name, and a check
ID gets the shipped IDs as examples, because a command check may add its own.
*/
function copySchemaExamples(zodSchema: z.core.$ZodType, jsonSchema: z.core.JSONSchema.BaseSchema): void {
    const definition = z.globalRegistry.get(zodSchema);
    if (definition?.['examples'] !== undefined) Object.assign(jsonSchema, { examples: definition['examples'] });
    if (definition?.value_names === 'configurations')
        jsonSchema.enum = readConfigurations().keys().toArray().toSorted(compareText);
    if (definition?.value_names !== 'checks') return;
    shipped.checks ??= listChecksById(readConfigurations().values());
    jsonSchema.examples = shipped.checks.keys().toArray();
}

function normalizeSchemaNode(zodSchema: z.core.$ZodType, jsonSchema: z.core.JSONSchema.BaseSchema): void {
    if (zodSchema instanceof z.ZodArray && jsonSchema.$ref !== undefined) jsonSchema.type = 'array';
    for (const key of HIDDEN_FACT_KEYS) Reflect.deleteProperty(jsonSchema, key);
    if (zodSchema instanceof z.ZodDefault && zodSchema.def.innerType instanceof z.ZodUnion) {
        delete jsonSchema.minimum;
        delete jsonSchema.maximum;
        jsonSchema.default = zodSchema.def.defaultValue;
    }
    copySchemaExamples(zodSchema, jsonSchema);
}

export function buildSettingsReference(configurations: Configuration[]): SettingReference[] {
    const variants = listSettingVariants(configurations);
    const fields = Object.entries(settingsSchema.shape);
    return fields.map(([key, schema]) => buildSettingNode(key, schema, variants));
}

export function buildJsonSchema(): z.core.JSONSchema.JSONSchema {
    const converted = z.toJSONSchema(settingsSchema, {
        io: 'input',
        reused: 'ref',
        override: ({ zodSchema, jsonSchema }) => {
            normalizeSchemaNode(zodSchema, jsonSchema);
        },
    });
    return {
        $schema: JSON_SCHEMA_DIALECT,
        $id: DOCS_PATHS.schema,
        title: SETTINGS_FILE,
        description: SCHEMA_DESCRIPTION,
        ...converted,
    };
}
