import { z } from 'zod';
import type { KeyPath } from '#cli/types/parsers.ts';
import type { Setting } from '#cli/types/settings.ts';
import { PATH_ROLES } from '#cli/config/settings/fields.ts';
import { toolsSchema } from '#cli/schemas/settings/tools.ts';
import { formatSchema } from '#cli/schemas/settings/fields.ts';
import { namingSchema, importRulesSchema } from '#cli/schemas/settings/tables.ts';
import { configurationTableSchemas } from '#cli/schemas/settings/configurations.ts';
import { CATEGORY_PARENTS, NAMING_KEY_LENGTH } from '#cli/config/settings/values.ts';
import { scopeSchema, ignoreSchema, settingsSchema, commandCheckSchema } from '#cli/schemas/settings/file.ts';

export const RECORD_FIELDS: Readonly<Record<string, readonly string[]>> = Object.fromEntries(
    Object.entries({
        scope: scopeSchema.pick({
            path: true,
            configurations: true,
            removed_configurations: true,
            test_files: true,
        }).shape,
        command_check: commandCheckSchema.in.shape,
        ignore: ignoreSchema.shape,
        import_rule: importRulesSchema.unwrap().element.shape,
        'format.override': formatSchema.shape.override.unwrap().element.shape,
        'naming.exception': namingSchema.shape.exception.unwrap().element.shape,
        'coverage.swift_target': configurationTableSchemas.coverage.unwrap().shape.swift_target.unwrap().element.shape,
        'licenses.allowed_package': configurationTableSchemas.licenses.unwrap().shape.allowed_package.unwrap().element
            .shape,
        'tools.eslint.override': toolsSchema.shape.eslint.unwrap().shape.override.unwrap().element.shape,
        'json.schemas': configurationTableSchemas.json.unwrap().shape.schemas.unwrap().element.shape,
    }).map(([name, fields]) => [name, Object.keys(fields)]),
);

function getSettingValueType(schema: z.ZodType, { isPath }: { isPath: boolean }): Setting['type'] {
    if (schema instanceof z.ZodArray) return 'list';
    if (schema instanceof z.ZodNumber) return 'number';
    if (schema instanceof z.ZodBoolean) return 'boolean';
    if (schema instanceof z.ZodObject || schema instanceof z.ZodRecord) return 'table';
    return isPath ? 'path' : 'string';
}

export function unwrapFieldSchema(schema: z.ZodType): z.ZodType {
    let inner = schema;
    while (
        inner instanceof z.ZodOptional ||
        inner instanceof z.ZodNullable ||
        inner instanceof z.ZodReadonly ||
        inner instanceof z.ZodDefault ||
        inner instanceof z.ZodPrefault
    )
        inner = inner.unwrap() as z.ZodType;
    return inner;
}

/**
Unwrap a setting schema down to the schema of its value. Optional, nullable, readonly, default, and prefault layers fall
away, and a pipe gives its schema side: the input of a transform, or the output of a preprocess. A union of a setting
lists its plain value first and the other forms that a user may write after it, such as a table of the value with its
reason, so the unwrap takes the first option.
*/
export function unwrapSetting(schema: z.ZodType): z.ZodType {
    let inner = unwrapFieldSchema(schema);
    while (inner instanceof z.ZodPipe || inner instanceof z.ZodUnion) {
        let next = inner instanceof z.ZodUnion ? inner.options[0] : inner.out;
        if (inner instanceof z.ZodPipe && next instanceof z.ZodTransform) next = inner.in;
        inner = unwrapFieldSchema(next as z.ZodType);
    }
    return inner;
}

/**
Unwrap a setting schema as a user writes it and keep its union, for a walk that picks the option by the key or the
value it holds, or that describes the union itself. A pipe gives its input, so the walk stops at a preprocess: a rule
table words the errors of its own rules.
*/
export function unwrapSchemaPipes(schema: z.ZodType): z.ZodType {
    let inner = unwrapFieldSchema(schema);
    while (inner instanceof z.ZodPipe) inner = unwrapFieldSchema(inner.in as z.ZodType);
    return inner;
}

export function findSchemaAt(segments: KeyPath, root: z.ZodType = settingsSchema): z.ZodType | undefined {
    let schema: z.ZodType | undefined = root;
    for (const segment of segments) schema = findChildSchema(schema, segment);
    return schema;
}

export function findSettingSchema(key: string, root?: z.ZodType): z.ZodType | undefined {
    return findSchemaAt(key.split('.'), root);
}

/**
Tell whether a setting is written at the root alone, because the table of a [[scope]] record has no such key.
*/
export function isRootOnlySetting(key: string): boolean {
    return findSettingSchema(key, scopeSchema) === undefined;
}

export function findNamingParent(key: string): string | undefined {
    if (!key.startsWith('naming.') || findSettingSchema(key) !== undefined) return undefined;
    const [table = '', language = '', category = '', field = ''] = key.split('.', NAMING_KEY_LENGTH);
    const parent = CATEGORY_PARENTS[category];
    return parent === undefined ? `${table}.${language}.cases` : `${table}.${language}.${parent}.${field}`;
}

export function findChildSchema(schema: z.ZodType | undefined, segment: KeyPath[number]): z.ZodType | undefined {
    const table = schema === undefined ? undefined : unwrapSchemaPipes(schema);
    if (table instanceof z.ZodUnion)
        return table.options
            .map((option) => findChildSchema(option as z.ZodType, segment))
            .find((child) => child !== undefined);
    if (table instanceof z.ZodRecord) return table.valueType as z.ZodType;
    if (typeof segment === 'number' && table instanceof z.ZodArray) return table.element as z.ZodType;
    return table instanceof z.ZodObject ? (table.shape[String(segment)] as z.ZodType | undefined) : undefined;
}

export function getSettingType(schema: z.ZodType): Pick<Setting, 'type' | 'path_role'> {
    const inner = unwrapSetting(schema);
    const metadata = schema.meta() ?? inner.meta();
    const elementRole = inner instanceof z.ZodArray ? (inner.element as z.ZodType).meta()?.path_role : undefined;
    const role = metadata?.path_role ?? elementRole;
    const pathRole = PATH_ROLES.find((allowed) => allowed === role);
    return {
        type: getSettingValueType(inner, { isPath: pathRole !== undefined }),
        ...(pathRole !== undefined && { path_role: pathRole }),
    };
}

/**
Get the last segment of a dotted setting key.
*/
export function extractKeyName(key: string): string {
    return key.slice(key.lastIndexOf('.') + 1);
}
