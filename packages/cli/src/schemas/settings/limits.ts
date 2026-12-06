import { z } from 'zod';
import { LIMIT_CHECKS } from '#cli/manifests/limits.ts';
import { LIMIT_DEFINITIONS } from '#cli/config/settings/fields.ts';
import { BIOME_COMPLEXITY_MAX } from '#cli/config/settings/tables.ts';
import type { LanguageLimitField, LanguageLimitSchemas } from '#cli/types/settings.ts';
import { buildReasonedFields, nonnegativeIntegerSchema } from '#cli/schemas/settings/fields.ts';

function addLimitLanguages<Fields extends Record<string, z.ZodType>>(fields: Fields): Fields {
    for (const [field, schema] of Object.entries(fields)) {
        const languages = [
            ...new Set(
                LIMIT_CHECKS.filter((limitCheck) => limitCheck.limits.includes(field)).flatMap(
                    (limitCheck) => limitCheck.languages,
                ),
            ),
        ];
        if (languages.length > 0) z.globalRegistry.add(schema, { ...schema.meta(), languages });
    }
    return fields;
}

export const limitFields = addLimitLanguages(
    buildReasonedFields(
        {
            max_file_lines: nonnegativeIntegerSchema,
            max_function_lines: nonnegativeIntegerSchema,
            max_function_parameters: nonnegativeIntegerSchema,
            max_function_statements: nonnegativeIntegerSchema,
            max_block_nesting: nonnegativeIntegerSchema,
            max_callback_nesting: nonnegativeIntegerSchema,
            max_cognitive_complexity: z.int().min(1).max(BIOME_COMPLEXITY_MAX),
            max_cyclomatic_complexity: nonnegativeIntegerSchema,
            max_function_branches: nonnegativeIntegerSchema,
            max_function_returns: nonnegativeIntegerSchema,
            max_function_assignments: nonnegativeIntegerSchema,
            max_closure_lines: nonnegativeIntegerSchema,
            max_type_lines: nonnegativeIntegerSchema,
            max_index_exports: nonnegativeIntegerSchema,
            trivial_function_statements: z.int().min(1),
            min_shared_prefix_files: nonnegativeIntegerSchema,
        },
        LIMIT_DEFINITIONS,
    ),
);

const languageLimitFieldsSchema = z.strictObject(limitFields).partial();
const languageLimits = Object.fromEntries(
    [...new Set(LIMIT_CHECKS.flatMap((limitCheck) => limitCheck.languages))].map((language) => {
        const fields = new Set(
            LIMIT_CHECKS.filter((limitCheck) => limitCheck.languages.includes(language)).flatMap(
                (limitCheck) => limitCheck.limits,
            ),
        );
        return [
            language,
            languageLimitFieldsSchema
                .pick(
                    Object.fromEntries(
                        Object.keys(limitFields)
                            .filter((field) => fields.has(field))
                            .map((field) => [field, true]),
                    ) as Record<keyof LanguageLimitField, true>,
                )
                .optional()
                .meta({
                    variantOf: 'limits',
                    description: `Size and complexity limits for ${language} files and functions.`,
                }),
        ];
    }),
) as LanguageLimitSchemas;

export const limitsSchema = z
    .strictObject({ ...limitFields, ...languageLimits })
    .register(z.globalRegistry, { id: 'limits' });
