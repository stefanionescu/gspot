import { z } from 'zod';
import { configTableSchema } from '#cli/schemas/parsers.ts';
import { levelSchema } from '#cli/schemas/manifests/fields.ts';
import { lintCommandSchema } from '#cli/schemas/repository.ts';
import { formatSchema } from '#cli/schemas/settings/fields.ts';
import { CONFIGURATION_ORIGINS } from '#cli/config/repository/files.ts';

/**
Read the options of a config that init replaces. An option that gspot does not know, or a value that gspot.toml cannot
hold, goes to `dropped`, so a config of the user reaches the table and stops nothing.
*/
function buildCarriedSchema<Shape extends z.ZodRawShape>(shape: Shape) {
    const carriedSchema = z.object(shape).partial();
    return configTableSchema.transform((table) => {
        const groups = Map.groupBy(
            Object.entries(table),
            ([key, value]) => Object.hasOwn(shape, key) && (shape[key] as z.ZodType).safeParse(value).success,
        );
        return {
            ...carriedSchema.parse(Object.fromEntries(groups.get(true) ?? [])),
            dropped: (groups.get(false) ?? []).map(([key]) => key),
        };
    });
}

const { shape: format } = formatSchema;

const prettierFields = {
    tabWidth: format.indent_width.unwrap(),
    printWidth: format.print_width.unwrap(),
    singleQuote: z.boolean(),
    useTabs: z.boolean(),
    semi: format.semicolons.unwrap(),
    trailingComma: format.trailing_commas.unwrap(),
    bracketSpacing: format.bracket_spacing.unwrap(),
    arrowParens: format.arrow_parens.unwrap(),
    proseWrap: format.prose_wrap.unwrap(),
};

export const prettierOptionsSchema = buildCarriedSchema(prettierFields);

const overridesSchema = z.object({
    files: z.union([z.string(), z.string().array()]),
    excludeFiles: z.unknown().optional(),
    options: prettierOptionsSchema,
});

export const prettierSettingsSchema = buildCarriedSchema({ ...prettierFields, overrides: overridesSchema.array() });

const ruffRuleFields = {
    select: z.string().array(),
    'extend-select': z.string().array(),
    ignore: z.string().array(),
    'extend-ignore': z.string().array(),
    'per-file-ignores': z.record(z.string(), z.string().array()),
    'extend-per-file-ignores': z.record(z.string(), z.string().array()),
};

export const ruffOptionsSchema = buildCarriedSchema({
    ...ruffRuleFields,
    'line-length': format.print_width.unwrap(),
    'indent-width': format.indent_width.unwrap(),
    exclude: z.string().array(),
    'extend-exclude': z.string().array(),
    lint: buildCarriedSchema(ruffRuleFields),
    format: buildCarriedSchema({
        'quote-style': format.quotes,
        'indent-style': format.indent_style.unwrap(),
    }),
});

export const printedRulesSchema = z.looseObject({ rules: configTableSchema });

export const ruffProjectSchema = z.looseObject({
    tool: z.looseObject({ ruff: ruffOptionsSchema.optional() }).optional(),
});

export const pyrightScopeSchema = z.looseObject({
    include: z.string().array().default([]),
    exclude: z.string().array().default([]),
    typeCheckingMode: z.string().optional(),
});

export const pyrightProjectSchema = z.looseObject({
    tool: z
        .looseObject({ basedpyright: pyrightScopeSchema.optional(), pyright: pyrightScopeSchema.optional() })
        .optional(),
});

export const generatedFilesSchema = z.strictObject({
    written: z.string().array().meta({ description: 'The generated files that gspot created or replaced.' }),
    unchanged: z.string().array().meta({ description: 'The generated files that already matched `gspot.toml`.' }),
    deleted: z.string().array().meta({
        description: 'The generated files that gspot deleted because no setting needs them.',
    }),
    updated: z.string().array().meta({ description: 'The files where gspot changed only its own block or keys.' }),
    notes: z.string().array(),
});

export const initFileRowSchema = z.strictObject({
    path: z.string().meta({ description: 'The path of the file, or of a folder that ends in `/`.' }),
    note: z.string().meta({
        description: 'What the file holds or why init lists it, such as the tool whose generated file replaces it.',
    }),
});

export const carryoverRowSchema = z.strictObject({
    path: z.string().meta({ description: 'The tool config that init replaces.' }),
    tool: z.string().meta({ description: 'The tool that reads the config.' }),
    section: z.string().optional().meta({
        description:
            'The section of a shared file that holds the config, such as the `eslintConfig` key of `package.json`.',
    }),
    covered: z.int().meta({ description: 'The number of rules that gspot already runs.' }),
    carried: z.string().array().readonly().meta({ description: 'What init copies into `gspot.toml`.' }),
    differing: z.string().array().readonly().meta({ description: 'The options to set after init.' }),
    reasons: z.string().array().readonly().meta({ description: 'The weaker values that need a reason.' }),
    plugins: z.string().array().readonly().meta({ description: 'What to keep with a plugin record.' }),
    commandChecks: z.string().array().readonly().meta({
        description: 'What to keep with a command check of your own.',
    }),
    dropped: z.string().array().readonly().meta({ description: 'What init leaves out.' }),
});

export const leftOutSettingSchema = z.strictObject({
    key: z.string().meta({ description: 'The setting.' }),
    note: z.string().meta({ description: 'Why init leaves it out.' }),
});

export const initPlanSchema = z.strictObject({
    from: z
        .strictObject({
            file: z.string().meta({ description: 'The `gspot.toml` that `--from` names, as written.' }),
            leftOutSettings: leftOutSettingSchema.array().meta({
                description: 'The settings of that file that init leaves out.',
            }),
        })
        .optional()
        .meta({ description: 'With `--from`, the file that it names and the settings that init leaves out.' }),
    level: levelSchema.meta({ description: 'The level that init sets.' }),
    configurations: z
        .strictObject({
            configuration: z.string().meta({ description: 'The name of the configuration.' }),
            origin: z.enum(CONFIGURATION_ORIGINS).meta({
                description:
                    'Why init selects it: `named` by `--configurations`, `template` by the file that `--from` names, or `detected` from the files and dependencies. It is `suggested` by a detected configuration, `required` by another selected configuration, or `always` selected in every repository.',
            }),
            scopes: z.string().array().meta({ description: 'The outermost scopes that select it.' }),
            checks: z.int().meta({ description: 'The number of its checks that run at the level.' }),
            checksOff: z.int().meta({ description: 'The number of its checks that the level turns off.' }),
        })
        .array()
        .meta({ description: 'One row per selected configuration.' }),
    write: initFileRowSchema.array().meta({ description: 'The files that init writes.' }),
    deleted: initFileRowSchema.array().meta({
        description: 'The tool configs that init deletes, and the tool that replaces each one.',
    }),
    keep: initFileRowSchema.array().meta({
        description: 'The files that init leaves as they are, such as a CI file or a hook of another tool.',
    }),
    change: initFileRowSchema.array().meta({
        description: 'The files that init edits in place, such as the block it adds to `AGENTS.md`.',
    }),
    lintFolders: initFileRowSchema.array().meta({
        description: 'The folders of lint scripts, which you delete when nothing calls them.',
    }),
    lintCommands: lintCommandSchema.array().meta({
        description: 'One row per lint command that gspot replaces, with what to do.',
    }),
    carryover: carryoverRowSchema.array().meta({
        description: 'One row per replaced tool config, with what happens to its rules and options.',
    }),
});
