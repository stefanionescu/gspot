import { z } from 'zod';
import { posix } from 'node:path';
import { checkSchema } from '#cli/schemas/manifests/checks.ts';
import { manifestToolSchema } from '#cli/schemas/manifests/tools.ts';
import { JAVASCRIPT_RUNTIMES } from '#cli/config/parsers/projects.ts';

import {
    GROUPS,
    CASE_NAMES,
    GSPOT_PATHS,
    NAME_PATTERN,
    RULE_FILE_PATTERN,
    SHIPPED_FILES_FOLDER,
} from '#cli/config/manifests.ts';
import {
    filesSchema,
    levelSchema,
    regexSchema,
    stringsSchema,
    conditionSchema,
    nonemptyStringSchema,
    identifierCategorySchema,
    writtenNamingExceptionSchema,
} from '#cli/schemas/manifests/fields.ts';

const pathContainerSchema = z.strictObject({
    open: z.string().min(1),
    close: z.string(),
    category: identifierCategorySchema,
});

const wordListSchema = z.strictObject({
    words: z.string().array(),
    categories: z.string().array().optional(),
    first_word: z.boolean().optional(),
    whole_name: z.boolean().optional(),
});

const categoryCasesSchema = z.strictObject({ cases: z.enum(CASE_NAMES).array() });

const languageSchema = z.strictObject({ categories: z.record(z.string(), categoryCasesSchema) });

const selectorSchema = z.strictObject({
    level: levelSchema.default('basic'),
    selector: z.string().min(1),
    message: z.string().min(1),
    files: z.string().min(1).array().min(1).optional(),
    dependencies: stringsSchema,
});

const pointerSchema = z.strictObject({
    path: z.string(),
    folders: z.string().min(1).array().min(1).optional(),
    body: z.string(),
    note: z.string().min(1).optional(),
    inherit: z.boolean().optional(),
    overrides: z.boolean().optional(),
});

const consumerNamesSchema = z
    .union([z.string().min(1), z.string().min(1).array().min(1)])
    .transform((names) => (typeof names === 'string' ? [names] : names))
    .default([]);

const configFileSchema = z
    .strictObject({
        level: levelSchema.optional(),
        target: z.string(),
        source: z.string().min(1).optional(),
        root: z.boolean().default(false),
        tool: consumerNamesSchema,
        check: consumerNamesSchema,
        pointer: pointerSchema.optional(),
        per_scope: z.boolean().default(false),
        references: stringsSchema,
    })
    .refine((config) => !(config.root && config.per_scope), {
        error: 'A config_file record sets root or per_scope, not both.',
        path: ['per_scope'],
    })
    .transform(({ target, ...config }) => {
        if (config.pointer?.folders !== undefined)
            return {
                ...config,
                file: target,
                pointer: { ...config.pointer, folders: config.pointer.folders },
            };
        return {
            ...config,
            file: target,
            source: posix.join(SHIPPED_FILES_FOLDER, config.source ?? target),
        };
    });

const detectionSchema = z.strictObject({
    content: z.record(z.string().min(1), regexSchema).default({}),
    extensions: stringsSchema,
    filenames: stringsSchema,
    dependencies: stringsSchema,
    absent_dependencies: stringsSchema,
    runtimes: z.enum(JAVASCRIPT_RUNTIMES).array().default([]),
    tags: stringsSchema,
    paths: stringsSchema,
    project_files: stringsSchema,
});

const allLevelRulesSchema = z
    .string()
    .min(1)
    .array()
    .transform((rules) => new Set(rules));

const rulesOffSchema = z.strictObject({
    rules: z.string().min(1).array().min(1),
    reason: nonemptyStringSchema,
    files: z.string().min(1).array().min(1).optional(),
});

const clientEnvironmentSchema = z.strictObject({
    dependencies: stringsSchema,
    files: z.string().min(1).array().min(1),
    public_prefixes: z.string().min(1).array().min(1),
    allowed_names: z.string().min(1).array().optional(),
});

const forwardingFilesSchema = z.strictObject({
    files: z.string().min(1).array().min(1),
    reason: nonemptyStringSchema,
});

const commitlintTableSchema = z.strictObject({ rules: z.record(z.string(), z.json().array()).default({}) });

const namingTableSchema = z.strictObject({
    path_containers: pathContainerSchema.array().default([]),
    lists: z
        .object({ folders: wordListSchema })
        .catchall(wordListSchema)
        .default({ folders: { words: [] } }),
    allowed_names: z.string().array().default([]),
    allowed_phrases: z.string().array().default([]),
    languages: z.record(z.string(), languageSchema).default({}),
    exception: writtenNamingExceptionSchema.array().default([]),
});

export const semgrepRulesSchema = z.object({
    rules: z.array(z.object({ id: nonemptyStringSchema, message: nonemptyStringSchema })).min(1),
});

export const manifestSchema = z
    .strictObject({
        folder: z.string(),
        defaults: z.record(z.string().min(1), z.json()).default({}),
        commitlint: commitlintTableSchema.prefault({}),
        eslint: z
            .strictObject({
                all_level_rules: allLevelRulesSchema.prefault([]),
                selectors: selectorSchema.array().default([]),
                rules_off: rulesOffSchema.array().default([]),
                forwarding_files: forwardingFilesSchema.array().default([]),
                client_environment: clientEnvironmentSchema.array().default([]),
                required_tools: z.string().min(1).array().default([]),
            })
            .prefault({}),
        markdownlint: z
            .strictObject({ rules_off: rulesOffSchema.omit({ files: true }).array().default([]) })
            .prefault({}),
        shared_prefixes: z.strictObject({ prefixes: stringsSchema, kinds: stringsSchema }).prefault({}),
        ignored_paths: z.string().min(1).array().default([]),
        route_files: z.string().min(1).array().default([]),
        generated: z.string().min(1).array().default([]),
        allowed_words: stringsSchema,
        ci_setup: z.string().min(1).array().array().default([]),
        configuration: z.strictObject({
            name: z.string().regex(NAME_PATTERN),
            group: z.enum(GROUPS),
            title: z.string(),
            requires: stringsSchema,
            suggests: stringsSchema,
            always_selected: z.boolean().default(false),
            description: nonemptyStringSchema,
        }),
        detect: detectionSchema.optional(),
        files: filesSchema.prefault({}),
        tool: manifestToolSchema.array().default([]),
        config_file: configFileSchema.array().default([]),
        check: checkSchema.array().default([]),
        naming: namingTableSchema.optional(),
        rules: z
            .record(
                z.string().regex(RULE_FILE_PATTERN),
                conditionSchema
                    .pick({
                        dependencies: true,
                        filenames: true,
                        tags: true,
                        runtimes: true,
                    })
                    .partial()
                    .pipe(detectionSchema),
            )
            .default({}),
        ruff: z.strictObject({ basic: stringsSchema, all: stringsSchema }).prefault({}),
    })
    .transform(({ tool, config_file: configs, check, detect, ...rest }) => ({
        ...rest,
        detect: detect ?? detectionSchema.strip().parse(rest.files),
        tools: tool,
        configs: configs.map((config) => ({
            ...config,
            path: config.root
                ? config.file
                : posix.join(GSPOT_PATHS.configurations, rest.configuration.name, config.file),
        })),
        checks: check.map(({ name, ...fields }) => ({ ...fields, id: `${rest.configuration.name}/${name}` })),
    }));
