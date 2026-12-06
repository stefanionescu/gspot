import { z } from 'zod';
import { CHECK_RUNS } from '#cli/config/manifests.ts';
import { RESERVED_SEGMENTS } from '#cli/config/system.ts';
import { stripTrailingSlashes } from '#cli/system/paths.ts';
import { toolsSchema } from '#cli/schemas/settings/tools.ts';
import { levelSchema } from '#cli/schemas/manifests/fields.ts';
import { hooksSchema } from '#cli/schemas/settings/general.ts';
import { limitsSchema } from '#cli/schemas/settings/limits.ts';
import { MISSING_REASON_MESSAGE } from '#cli/config/settings/validation.ts';
import { configurationTableSchemas } from '#cli/schemas/settings/configurations.ts';
import { checkFieldsSchema, commandCheckFields } from '#cli/schemas/manifests/checks.ts';
import { ciSchema, namingSchema, ruleFilesSchema, importRulesSchema } from '#cli/schemas/settings/tables.ts';

import {
    globSchema,
    formatSchema,
    relativePathSchema,
    nonemptyPathsSchema,
    configurationNameSchema,
    removedConfigurationsSchema,
} from '#cli/schemas/settings/fields.ts';
import {
    DEVICE_NAME,
    LEVEL_SUMMARY,
    UNSAFE_PATH_END,
    COMMAND_CHECK_ID,
    WEAKENINGS_CHECK,
    ALL_LEVEL_SUMMARY,
    COMMAND_CHECK_WHY,
    GSPOT_FOLDER_PATH,
    SETTINGS_EXAMPLES,
    UNSAFE_CHARACTERS,
    COMMAND_CHECK_HELP,
    TABLE_DESCRIPTIONS,
    SCOPE_PATH_MESSAGES,
    NO_CHECK_RULE_MESSAGE,
    NO_CHECK_PATHS_MESSAGE,
    WEAKENINGS_IGNORE_MESSAGE,
    TOOL_TIMEOUT_SECONDS_DEFAULT,
} from '#cli/config/settings/file.ts';

function setTableDescriptions<Shape extends Record<string, z.ZodType>>(shape: Shape): Shape {
    return Object.fromEntries(
        Object.entries(shape).map(([name, schema]) => {
            const description = TABLE_DESCRIPTIONS[name];
            return [name, description === undefined ? schema : schema.meta({ description })];
        }),
    ) as Shape;
}

export const ignoreSchema = z
    .strictObject({
        check: z.string().optional().meta({
            value_names: 'checks',
            description:
                'The check to ignore: a shipped check or a command check. Leave it out to keep the paths out of every check but the secret scans, which accept only an ignore that names them.',
        }),
        rule: z.string().optional().meta({
            description: 'One lint rule of that check, or the fingerprint of one finding.',
        }),
        paths: nonemptyPathsSchema.optional().meta({
            description:
                'Where the ignore applies. A path that starts with `!` puts files back. A tool whose config cannot state that, such as Ruff, then reads every path of the ignore. gspot drops its findings in the ignored files, but an editor still shows them, and `gspot check --fix` may apply its fixes there. ESLint puts files back only when the path before the `!` ends in `/**/*`, such as `src/**/*`.',
        }),
        reason: z.string({ error: MISSING_REASON_MESSAGE }).meta({
            description: 'Why you ignore the findings.',
        }),
    })
    .superRefine((ignore, context) => {
        if (ignore.check === WEAKENINGS_CHECK && ignore.rule === undefined)
            context.addIssue({ code: 'custom', path: ['rule'], message: WEAKENINGS_IGNORE_MESSAGE });
        if (ignore.check !== undefined) {
            return;
        }
        if (ignore.paths === undefined)
            context.addIssue({ code: 'custom', path: ['paths'], message: NO_CHECK_PATHS_MESSAGE });
        if (ignore.rule !== undefined)
            context.addIssue({
                code: 'custom',
                path: ['rule'],
                message: NO_CHECK_RULE_MESSAGE,
            });
    });

export const commandCheckSchema = z
    .strictObject({
        id: z
            .string()
            .regex(
                COMMAND_CHECK_ID,
                'Use a check ID without whitespace or commas, other than commit and push, which --only reads as stages.',
            )
            .meta({
                description:
                    'The check ID that `--only` and `[[ignore]] check` use, which may not match a shipped check.',
            }),
        command: commandCheckFields.command.unwrap().meta({
            description: 'The executable and arguments to run on selected files.',
        }),
        paths: nonemptyPathsSchema.meta({
            description: 'The files the check reads, as repository-relative globs.',
        }),
        outputs: relativePathSchema.array().min(1).optional().meta({
            description:
                'The files that the command writes. With outputs, the check runs the command in a copy and reports each output that differs from the committed file.',
        }),
        stage: commandCheckFields.stage.exclude(['message']).meta({
            description: 'The hook that runs this check: commit or push. A manual check runs only when you name it.',
        }),
        runs: z.enum(CHECK_RUNS).exclude(['history']).default('files').meta({
            description:
                'Which files the check reads: `files` reads the files of the run, `scope` reads every file of the root once one of them changes, and `once` reads every file of the repository. With `scope` or `once`, a deleted file that `paths` covers also runs the check.',
        }),
        summary: commandCheckFields.summary.meta({
            description: 'A short description shown in check listings.',
        }),
        help: commandCheckFields.help.meta({
            description: 'Instructions for resolving findings.',
        }),
        fix: commandCheckFields.fix.meta({
            description: 'The executable and arguments that correct findings.',
        }),
        exit_codes: commandCheckFields.exit_codes.meta({
            description:
                'Nonzero statuses that mean findings from command and fix. Other nonzero statuses mean execution failure.',
        }),
        output: commandCheckFields.output.meta({
            description: 'The parser and location patterns used to read findings.',
        }),
    })
    .transform(({ id, paths, outputs, summary, help, ...check }) => ({
        ...check,
        id,
        level: checkFieldsSchema.shape.level.parse(undefined),
        summary: summary ?? `Runs the repository's own check ${id}.`,
        why: COMMAND_CHECK_WHY,
        help: help ?? COMMAND_CHECK_HELP,
        files: checkFieldsSchema.shape.files.unwrap().parse({ paths, kinds: ['source', 'generated'] }),
        ...(outputs !== undefined && {
            generator_outputs: outputs.map((path) => ({ kind: 'path' as const, path })),
        }),
    }));

const { structure: rootStructure, json: rootJson, ...scopeTables } = configurationTableSchemas;

const rootBody = {
    ...scopeTables,
    tools: toolsSchema.optional(),
};

const scopeBody = setTableDescriptions({
    ...rootBody,
    dependencies: configurationTableSchemas.dependencies.unwrap().omit({ min_release_age_days: true }).optional(),
    prose: configurationTableSchemas.prose.unwrap().omit({ banned_headings: true }).optional(),
    coverage: z
        .strictObject({
            min_line_percent: configurationTableSchemas.coverage.unwrap().shape.min_line_percent,
            min_branch_percent: configurationTableSchemas.coverage.unwrap().shape.min_branch_percent,
            min_function_percent: configurationTableSchemas.coverage.unwrap().shape.min_function_percent,
            min_statement_percent: configurationTableSchemas.coverage.unwrap().shape.min_statement_percent,
        })
        .optional(),
    licenses: configurationTableSchemas.licenses.unwrap().omit({ allowed_package: true }).optional(),
    naming: namingSchema.omit({ exception: true }).optional(),
    structure: rootStructure.unwrap().pick({ environment_readers: true }).optional(),
    format: formatSchema.optional(),
    tools: toolsSchema
        .extend({
            eslint: toolsSchema.shape.eslint
                .unwrap()
                .omit({ override: true })
                .optional()
                .describe(toolsSchema.shape.eslint.description as string),
        })
        .optional(),
});

export const scopeSchema = z.strictObject({
    path: relativePathSchema
        .refine(
            (path) =>
                stripTrailingSlashes(path)
                    .split('/')
                    .every(
                        (segment) =>
                            !RESERVED_SEGMENTS.has(segment) &&
                            !UNSAFE_CHARACTERS.test(segment) &&
                            !UNSAFE_PATH_END.test(segment) &&
                            !DEVICE_NAME.test(segment),
                    ),
            SCOPE_PATH_MESSAGES.portable,
        )
        .refine((path) => !GSPOT_FOLDER_PATH.test(path.normalize('NFC')), SCOPE_PATH_MESSAGES.gspot)
        .meta({
            description: 'The folder of the scope; no two records may name the same folder.',
        }),
    configurations: configurationNameSchema.array().default([]).meta({
        description: 'Configurations for this folder, on top of the root ones; `gspot add --scope` writes this list.',
    }),
    removed_configurations: removedConfigurationsSchema.prefault({}).meta({
        reason_for: 'adding',
        description:
            'Configurations removed in this folder, each with the reason why; only `gspot add` and `gspot remove` write this table.',
    }),
    test_files: globSchema.array().optional().meta({
        description: 'More test files for this folder, added to the root list.',
    }),
    ...scopeBody,
});

export const rootSettingSchemas = {
    level: levelSchema.default('basic').meta({
        description: `${LEVEL_SUMMARY} ${ALL_LEVEL_SUMMARY}`,
    }),
    tool_timeout_seconds: z.int().positive().default(TOOL_TIMEOUT_SECONDS_DEFAULT).meta({
        description:
            'The time limit in seconds for every tool command, including installation and version reads. Root only.',
    }),
    test_files: globSchema
        .array()
        .default([
            '**/test/**',
            '**/tests/**',
            '**/__tests__/**',
            '**/*.test.*',
            '**/*.spec.*',
            '**/test_*.py',
            '**/*_test.py',
            '**/conftest.py',
            '**/Tests/**',
            '**/*Tests.swift',
        ])
        .meta({
            description: 'The files that get the test rules of each linter.',
        }),
};

export const settingsSchema = z
    .strictObject(
        setTableDescriptions({
            ...rootSettingSchemas,
            configurations: configurationNameSchema.array().default([]).meta({
                description:
                    'The configurations this repository uses besides the always-selected ones. `gspot init` writes the detected ones here; `gspot add` and `gspot remove` change the list.',
            }),
            removed_configurations: removedConfigurationsSchema.prefault({}).meta({
                reason_for: 'adding',
                description:
                    'Configurations you removed, each with the reason why, which detection does not add back; only `gspot add` and `gspot remove` write this table.',
            }),
            scope: scopeSchema.array().optional(),
            ...rootBody,
            import_rule: importRulesSchema,
            ignore: ignoreSchema.array().optional(),
            command_check: commandCheckSchema.array().optional(),
            format: formatSchema.prefault({}),
            limits: limitsSchema.prefault({}),
            naming: namingSchema.prefault({}),
            json: rootJson,
            structure: rootStructure.unwrap().prefault({}),
            hooks: hooksSchema.prefault({}),
            ci: ciSchema.optional(),
            rule_files: ruleFilesSchema.prefault({}),
        }),
    )
    .superRefine((written, context) => {
        const records = [
            {
                key: 'import_rule',
                field: 'name',
                names: written.import_rule.map((rule) => rule.name),
            },
            {
                key: 'scope',
                field: 'path',
                names: (written.scope ?? []).map((scope) =>
                    stripTrailingSlashes(scope.path).normalize('NFC').toLowerCase(),
                ),
            },
            {
                key: 'command_check',
                field: 'id',
                names: (written.command_check ?? []).map((commandCheck) => commandCheck.id),
            },
        ];
        for (const { key, field, names } of records) {
            const seen = new Set<string>();
            for (const [index, name] of names.entries()) {
                if (seen.has(name))
                    context.addIssue({
                        code: 'custom',
                        path: [key, index, field],
                        message: `Two [[${key}]] records name ${name}. Keep one.`,
                    });
                seen.add(name);
            }
        }
    })
    .meta({ examples: SETTINGS_EXAMPLES });
