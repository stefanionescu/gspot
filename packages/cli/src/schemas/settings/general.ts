import { z } from 'zod';
import { licensesSchema } from '#cli/schemas/settings/tables.ts';
import { nonemptyStringSchema } from '#cli/schemas/manifests/fields.ts';

import {
    percentageSchema,
    relativePathSchema,
    buildReasonedFields,
    nonemptyStringsSchema,
    nonnegativeIntegerSchema,
} from '#cli/schemas/settings/fields.ts';
import {
    ALLOWED_WORD,
    REEXPORT_MODES,
    DOCS_DEFINITIONS,
    SPELLING_LOCALES,
    PROSE_DEFINITIONS,
    COVERAGE_DEFINITIONS,
    STRUCTURE_DEFINITIONS,
    REPOSITORY_DEFINITIONS,
    DEPENDENCIES_DEFINITIONS,
} from '#cli/config/settings/tables.ts';

export const generalTableSchemas = {
    structure: z
        .strictObject({
            ...buildReasonedFields(
                {
                    reexports: z.enum(REEXPORT_MODES),
                    min_duplicate_lines: z.int().positive(),
                    min_duplicate_tokens: z.int().positive(),
                },
                STRUCTURE_DEFINITIONS,
            ),
            environment_readers: relativePathSchema
                .array()
                .default([])
                .meta({
                    configurations: ['structure'],
                    description:
                        'The files that may read environment variables; other files get the values passed in. Empty turns the check off.',
                }),
        })
        .optional(),
    coverage: z
        .strictObject({
            ...buildReasonedFields(
                {
                    min_line_percent: percentageSchema,
                    min_branch_percent: percentageSchema,
                    min_function_percent: percentageSchema,
                    min_statement_percent: percentageSchema,
                },
                COVERAGE_DEFINITIONS,
            ),
            swift_target: z
                .strictObject({
                    name: nonemptyStringSchema.meta({
                        description: 'A Swift target named in the coverage report.',
                    }),
                    min_line_percent: percentageSchema.meta({
                        description:
                            'The least share of lines that the target must cover, in place of `coverage.min_line_percent`.',
                    }),
                    reason: z.string().optional().meta({
                        description: 'Why this target may cover less.',
                    }),
                })
                .array()
                .default([])
                .meta({
                    leftOut: 'repository',
                    configurations: ['swift'],
                    description: 'Line coverage minimums for named Swift targets.',
                }),
        })
        .optional(),
    dependencies: z
        .strictObject({
            ...buildReasonedFields(
                { min_release_age_days: nonnegativeIntegerSchema, allowed_registries: nonemptyStringsSchema },
                DEPENDENCIES_DEFINITIONS,
            ),
            bun_scanner: nonemptyStringSchema.optional().meta({
                leftOut: 'code',
                configurations: ['dependencies'],
                description:
                    'The npm package that Bun runs as its install security scanner. Without it, Bun runs no scanner.',
            }),
        })
        .optional(),
    docs: z.strictObject(buildReasonedFields({ allowed_urls: z.string().array() }, DOCS_DEFINITIONS)).optional(),
    licenses: licensesSchema.optional(),
    secrets: z
        .strictObject({
            environment_examples: nonemptyStringsSchema
                .default(['.env.example', '.env.template', '.env.sample', '.dev.vars.example'])
                .meta({
                    configurations: ['secrets'],
                    description:
                        'The example environment files to search for environment keys; a key may appear in any one of them.',
                }),
            environment_functions: nonemptyStringsSchema.default([]).meta({
                leftOut: 'repository',
                configurations: ['secrets'],
                description:
                    'Functions of this project that read environment variables, such as read_env. secrets/environment-examples reads the keys they take.',
            }),
        })
        .optional(),
    spelling: z
        .strictObject({
            locale: z
                .enum(SPELLING_LOCALES)
                .default('en')
                .meta({
                    configurations: ['spelling'],
                    description:
                        'The English locale typos checks against: en accepts every dialect; en-us, en-gb, en-ca, and en-au report the spellings of the other dialects. The fixer never changes a dialect spelling.',
                }),
            allowed_words: z
                .record(
                    z.string().regex(ALLOWED_WORD, 'Use a plain word, without a regular expression pattern.'),
                    z.string(),
                )
                .default({})
                .meta({
                    configurations: ['spelling'],
                    reason_values: true,
                    description:
                        'Words the spelling checks accept beyond the shipped spelling list, each with the reason it is a real word. A scope adds its words to the root words.',
                }),
        })
        .optional(),
    repository: z
        .strictObject(buildReasonedFields({ max_file_kilobytes: nonnegativeIntegerSchema }, REPOSITORY_DEFINITIONS))
        .optional(),
    prose: z
        .strictObject({
            banned_headings: z
                .string()
                .array()
                .default([])
                .meta({
                    configurations: ['prose'],
                    description: 'Headings this repository bans beyond the shipped list.',
                }),
            ...buildReasonedFields(
                {
                    max_sentence_words: nonnegativeIntegerSchema,
                    max_list_item_words: nonnegativeIntegerSchema,
                    max_paragraph_sentences: nonnegativeIntegerSchema,
                },
                PROSE_DEFINITIONS,
            ),
        })
        .optional(),
};

export const hooksSchema = z.strictObject({
    enabled: z.boolean().default(true).meta({
        description: 'Install and run the configured Git hooks.',
    }),
});
