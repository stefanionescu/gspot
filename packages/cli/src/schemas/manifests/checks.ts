import { z } from 'zod';

import {
    filesSchema,
    levelSchema,
    conditionSchema,
    nonemptyStringSchema,
    operatingSystemSchema,
} from '#cli/schemas/manifests/fields.ts';
import {
    STAGES,
    CHECK_RUNS,
    CHECK_NEEDS,
    GSPOT_IGNORE,
    NAME_PATTERN,
    MAX_EXIT_CODE,
    DEFAULT_PATTERN,
    CHECK_CWD_VALUES,
    RULE_FILE_PATTERN,
    SETTING_LANGUAGES,
    DEFAULT_FILE_PATTERN,
    DEFAULT_OUTPUT_FORMAT,
    DEFAULT_GROUPED_PATTERN,
    POSTGRES_MIGRATIONS_PATH,
} from '#cli/config/manifests.ts';

const findingExitCodesSchema = z.int().min(1).max(MAX_EXIT_CODE).array();

export const checkStageSchema = z.enum(STAGES);

export const commandSchema = z
    .string()
    .array()
    .min(1)
    .refine((command) => command[0] !== '', { error: 'The executable cannot be empty.', path: [0] })
    .meta({ prefixItems: [{ type: 'string', minLength: 1 }] });

const outputFieldsSchema = z.strictObject({
    file: z.string().describe('For json: the field that holds the file.').optional(),
    line: z.string().describe('For json: the field that holds the line.').optional(),
    column: z.string().describe('For json: the field that holds the column.').optional(),
    rule: z.string().describe('For json: the field that holds the lint rule.').optional(),
    fingerprint: z
        .string()
        .describe('For json: the field that names this one finding, which the rule of an ignore can name.')
        .optional(),
    message: z
        .union([z.string(), z.string().array()])
        .describe('For json: the field that holds the message, or the fields that join into it.')
        .optional(),
    fixable: z
        .string()
        .describe('For json: the field that is set, and not null, when the tool can fix the finding.')
        .optional(),
});

export const outputSchema = z
    .strictObject({
        format: z
            .union([
                z.literal('regex').meta({
                    description:
                        'Read findings from lines matched by pattern and its named file, line, column, rule, and message groups.',
                }),
                z.literal('grouped').meta({
                    description:
                        'Read a file heading matched by file_pattern, followed by findings matched by pattern.',
                }),
                z.literal('knip').meta({ description: 'Read Knip JSON issue categories and source positions.' }),
                z.literal('osv-scanner').meta({
                    description:
                        'Read OSV-Scanner JSON, with one finding for each vulnerability, its advisory IDs, and its fixed versions.',
                }),
                z.literal('semgrep').meta({
                    description: 'Read Semgrep JSON results and source parse errors, with locations and rule IDs.',
                }),
                z
                    .literal('typos')
                    .meta({ description: 'Read typos JSON and convert byte offsets to character columns.' }),
                z.literal('taplo').meta({ description: 'Read Taplo syntax errors and formatting differences.' }),
                z
                    .literal('vale')
                    .meta({ description: 'Read Vale JSON alerts by file, with locations and rule names.' }),
                z.literal('json').meta({
                    description: 'Read JSON findings using list, children, and fields to select report entries.',
                }),
                z.literal('none').meta({ description: 'Use the exit status without parsing output into findings.' }),
            ])
            .describe('How gspot reads the output: json, regex, grouped, none, or the format of a named tool.'),
        list: z.string().describe('For json: the path to the list of findings.').optional(),
        children: z
            .string()
            .array()
            .describe(
                'For json: the fields that lead from each item to its findings, one list per field. A finding without a field takes it from its parents.',
            )
            .optional(),
        line_base: z
            .union([z.literal(0), z.literal(1)])
            .describe('Whether the tool counts lines from 0 or 1.')
            .optional(),
        fields: outputFieldsSchema
            .optional()
            .describe('For json: the report fields that supply each finding property.'),
        pattern: z
            .string()
            .describe(
                'For regex: the pattern for one finding, with named groups file, line, column, rule, and message.',
            )
            .optional(),
        file_pattern: z
            .string()
            .describe('For grouped: the pattern for a line that names the file of the findings below it.')
            .optional(),
        fixable: z.string().describe('For regex: the pattern that marks a fixable finding.').optional(),
        message: z
            .string()
            .describe('For regex: the message of every finding whose pattern has no message group.')
            .optional(),
    })
    .transform((output) => {
        switch (output.format) {
            case 'regex': {
                return { ...output, format: 'regex' as const, pattern: output.pattern ?? DEFAULT_PATTERN };
            }
            case 'grouped': {
                return {
                    ...output,
                    format: 'grouped' as const,
                    pattern: output.pattern ?? DEFAULT_GROUPED_PATTERN,
                    file_pattern: output.file_pattern ?? DEFAULT_FILE_PATTERN,
                };
            }
            default: {
                return { ...output, format: output.format };
            }
        }
    });

export const commandCheckFields = {
    command: commandSchema.optional(),
    stage: checkStageSchema,
    summary: z.string().optional(),
    help: z.string().optional(),
    fix: commandSchema.optional(),
    exit_codes: findingExitCodesSchema.optional(),
    output: outputSchema.default(DEFAULT_OUTPUT_FORMAT),
};

const generatorOutputSchema = z.union([
    z.strictObject({ path: z.string() }).transform(({ path }) => ({ kind: 'path' as const, path })),
    z.strictObject({ pattern: z.string().min(1) }).transform(({ pattern }) => ({
        kind: 'pattern' as const,
        path: pattern,
    })),
    z.strictObject({ stdout: z.string() }).transform(({ stdout }) => ({
        kind: 'stdout' as const,
        path: stdout,
    })),
]);

// Expand the shorthand before planning so explain, deleted files and command runs share the same selector.
const checkFilesSchema = filesSchema
    .extend({ migrations: z.literal(true).optional() })
    .transform(({ migrations, ...files }) =>
        migrations === true ? { ...files, paths: [...files.paths, POSTGRES_MIGRATIONS_PATH] } : files,
    );

export const checkFieldsSchema = z.strictObject({
    ...commandCheckFields,
    output: outputSchema.optional(),
    name: z.string().regex(NAME_PATTERN),
    level: levelSchema.default('basic'),
    runs: z.enum(CHECK_RUNS).default('files'),
    generator_outputs: generatorOutputSchema.array().min(1).optional(),
    coverage_arguments: z.string().min(1).array().optional(),
    limits: z.union([nonemptyStringSchema.array(), z.record(nonemptyStringSchema, nonemptyStringSchema)]).optional(),
    limit_languages: z.enum(SETTING_LANGUAGES).array().optional(),
    reads_deleted_paths: z.boolean().optional(),
    rules: z.string().regex(RULE_FILE_PATTERN).array().min(1).optional().meta({
        description: 'The rule files that state what the check enforces, which gspot explain names.',
    }),
    run_in_copy: z.boolean().optional(),
    binary_files: z.boolean().optional(),
    large_files: z.boolean().optional().meta({
        description: 'The check reads files over repository.max_file_kilobytes, which other checks skip.',
    }),
    symlink_files: z.boolean().optional(),
    secret_scan: z.boolean().optional().meta({
        description:
            'The check finds leaked credentials. It reads the files that gspot writes, and only an ignore that names it accepts its findings.',
    }),
    env: z.record(z.string(), z.string()).optional(),
    instead_of: z.string().optional(),
    when: conditionSchema
        .pick({
            configuration: true,
            config_file: true,
            setting: true,
            dependencies: true,
            filenames: true,
            tags: true,
        })
        .partial()
        .optional(),
    needs: z.enum(CHECK_NEEDS).array().min(1).optional(),
    operating_systems: operatingSystemSchema.array().optional(),
    tool: z.union([z.string().min(1), z.string().min(1).array().min(1)]).optional(),
    files: checkFilesSchema.optional(),
    cwd: z.enum(CHECK_CWD_VALUES).optional(),
    summary: nonemptyStringSchema,
    example: z.string().trim().min(1),
    why: nonemptyStringSchema,
    help: nonemptyStringSchema.refine((help) => !help.includes(GSPOT_IGNORE), {
        error: `A check's help gives the fix alone. Remove ${GSPOT_IGNORE}: gspot explain names it.`,
    }),
});

export const checkSchema = checkFieldsSchema.transform(({ tool, ...check }) => {
    const [first, ...others] = Array.isArray(tool) ? tool : [];
    const executable = Array.isArray(tool) ? first : tool;
    return {
        ...check,
        ...(executable !== undefined && { tool: executable }),
        ...(others.length > 0 && { secondary_tools: others }),
    };
});
