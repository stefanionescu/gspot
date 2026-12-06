import { z } from 'zod';
import { getRequired } from '#cli/system/maps.ts';
import { CASE_NAMES } from '#cli/config/manifests.ts';
import { GLOB_EXCLUSION } from '#cli/config/system.ts';
import { nonemptyStringSchema } from '#cli/schemas/manifests/fields.ts';
import { NAMING_CATEGORY_DEFINITIONS } from '#cli/config/settings/tables.ts';
import type { ReasonedFields, ReasonedFieldDefinition } from '#cli/types/settings.ts';

import {
    INDENT_MAX,
    PROSE_WRAPS,
    ARROW_PARENS,
    QUOTE_STYLES,
    INDENT_DEFAULT,
    MAX_PERCENTAGE,
    PRINT_WIDTH_MAX,
    PRINT_WIDTH_MIN,
    TRAILING_COMMAS,
    PRINT_WIDTH_DEFAULT,
    REASON_DESCRIPTIONS,
    FORMAT_INDENT_STYLES,
    SETTING_ORIGIN_KINDS,
    RELATIVE_PATH_PATTERN,
    BOUND_REASON_DESCRIPTION,
    FORMAT_OVERRIDE_MIN_FIELDS,
    REMOVAL_REASON_DESCRIPTION,
} from '#cli/config/settings/fields.ts';

export const nonemptyStringsSchema = nonemptyStringSchema.array();

export const configurationNameSchema = z.string().meta({ value_names: 'configurations' });

export const removedConfigurationsSchema = z.record(
    configurationNameSchema,
    z.string().describe(REMOVAL_REASON_DESCRIPTION),
);

export const nonnegativeIntegerSchema = z.int().nonnegative();

export const percentageSchema = z.number().min(0).max(MAX_PERCENTAGE);

const formatFieldsSchema = z.strictObject({
    indent_style: z
        .enum(FORMAT_INDENT_STYLES)
        .default('space')
        .meta({
            configurations: ['format'],
            description: 'The character of one indent level.',
        }),
    indent_width: z
        .int()
        .min(1)
        .max(INDENT_MAX)
        .default(INDENT_DEFAULT)
        .meta({
            configurations: ['format'],
            description: 'Spaces per indent level.',
        }),
    print_width: z
        .int()
        .min(PRINT_WIDTH_MIN)
        .max(PRINT_WIDTH_MAX)
        .default(PRINT_WIDTH_DEFAULT)
        .meta({
            configurations: ['format'],
            description: 'The line width formatters wrap at.',
        }),
    quotes: z
        .enum(QUOTE_STYLES)
        .optional()
        .meta({
            configurations: ['format'],
            description:
                'The quote for the languages where a formatter chooses. When unset, Python gets double quotes and the other languages single.',
        }),
    trailing_commas: z
        .enum(TRAILING_COMMAS)
        .default('all')
        .meta({
            configurations: ['format'],
            description: 'Where trailing commas go.',
        }),
    semicolons: z
        .boolean()
        .default(true)
        .meta({
            configurations: ['format'],
            description: 'Whether JavaScript and TypeScript statements end with semicolons.',
        }),
    bracket_spacing: z
        .boolean()
        .default(true)
        .meta({
            configurations: ['format'],
            description: 'Whether Prettier prints spaces inside the braces of an object.',
        }),
    arrow_parens: z
        .enum(ARROW_PARENS)
        .default('always')
        .meta({
            configurations: ['format'],
            description: 'Whether Prettier keeps the parentheses around a single arrow function parameter.',
        }),
    prose_wrap: z
        .enum(PROSE_WRAPS)
        .default('preserve')
        .meta({
            configurations: ['format'],
            description: 'How Prettier wraps Markdown prose.',
        }),
});

export const relativePathSchema = z
    .string()
    .min(1)
    .regex(
        RELATIVE_PATH_PATTERN,
        'Use a relative path with forward slashes, without parent traversal or a drive prefix.',
    )
    .refine((path) => {
        const relative = path.replace(GLOB_EXCLUSION, '');
        return !relative.startsWith('/') && !relative.split('/').includes('..');
    }, 'Use a relative path with forward slashes, without parent traversal or a drive prefix.')
    .meta({ path_role: 'source' });

export const destinationPathSchema = relativePathSchema.meta({ path_role: 'destination' });

export const filePathSchema = relativePathSchema.meta({ path_role: 'file' });

export const globSchema = relativePathSchema.meta({ path_role: 'glob' });

export const nonemptyPathsSchema = globSchema.array().min(1);

/**
Build the fields of one settings table that take a value or a `{ value, reason }` table. A definition gives the
description, the default, and the metadata of its field, and `reason_for` picks the description of the reason.
*/
export function buildReasonedFields<Schemas extends Record<string, z.ZodType>>(
    schemas: Schemas,
    definitions: { readonly [Name in keyof Schemas]: ReasonedFieldDefinition<z.output<Schemas[Name]>> },
): ReasonedFields<Schemas> {
    const definitionsByName = new Map(Object.entries<ReasonedFieldDefinition>(definitions));
    const fields = Object.entries(schemas).map(([name, schema]) => {
        const definition = getRequired(definitionsByName, name, 'field definition');
        const reasonSchema = z
            .string()
            .describe(
                definition.reason_for === undefined
                    ? BOUND_REASON_DESCRIPTION
                    : REASON_DESCRIPTIONS[definition.reason_for],
            );
        const reasonedSchema = z
            .strictObject({ value: schema.describe(definition.description), reason: reasonSchema })
            .transform((reasoned) => reasoned.value);
        return [
            name,
            z
                .union([schema, reasonedSchema])
                .default(definition.default)
                .meta({ ...definition, reasoned: true }),
        ];
    });
    return Object.fromEntries(fields) as ReasonedFields<Schemas>;
}

export const namingCategorySchema = z
    .strictObject(
        buildReasonedFields(
            { max_characters: z.int().positive(), max_words: z.int().positive(), cases: z.enum(CASE_NAMES).array() },
            NAMING_CATEGORY_DEFINITIONS,
        ),
    )
    .register(z.globalRegistry, { id: 'namingCategory' });

type FormatFields = typeof formatFieldsSchema.shape;

const formatOverrideFields = Object.fromEntries(
    Object.entries(formatFieldsSchema.shape).map(([name, field]) => [
        name,
        field
            .unwrap()
            .optional()
            .describe(field.description as string),
    ]),
) as { [Name in keyof FormatFields]: z.ZodOptional<ReturnType<FormatFields[Name]['unwrap']>> };

const formatOverrideSchema = z
    .strictObject({
        paths: nonemptyPathsSchema.meta({
            description: 'The files these formatting values apply to.',
        }),
        ...formatOverrideFields,
    })
    .refine((override) => Object.keys(override).length >= FORMAT_OVERRIDE_MIN_FIELDS, {
        error: 'A format override needs at least one formatting option.',
    })
    .meta({ minProperties: FORMAT_OVERRIDE_MIN_FIELDS });

export const formatSchema = formatFieldsSchema.extend({
    override: formatOverrideSchema
        .array()
        .default([])
        .meta({
            configurations: ['format'],
            description: 'Formatting options for repository-relative paths, in order.',
        }),
});

export const settingOriginSchema = z.strictObject({
    kind: z.enum(SETTING_ORIGIN_KINDS).meta({
        description:
            'Where the value comes from: `default` for a default of gspot, or `configuration` for a default of a configuration. It is `root` for the top level of `gspot.toml`, `scope` for a scope, and `unset` for no value.',
    }),
    name: z.string().meta({
        description:
            'The name of the source: `gspot` for a default, the name of the configuration, `gspot.toml` for the root, the path of the scope, or empty when `unset`.',
    }),
});

export const removedConfigurationSchema = z.strictObject({
    name: z.string().meta({ description: 'The name of the configuration.' }),
    scope: z.string().meta({ description: 'The path of the scope that removes it, or empty for the root.' }),
    reason: z.string().meta({ description: 'Why the scope removes it.' }),
});
