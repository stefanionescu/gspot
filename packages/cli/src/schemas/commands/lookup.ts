import { z } from 'zod';
import { checkStateSchema } from '#cli/schemas/engine.ts';
import { ignoreSchema } from '#cli/schemas/settings/file.ts';
import { toolInspectionSchema } from '#cli/schemas/tools.ts';
import { CI_PROVIDERS } from '#cli/config/repository/setup.ts';
import { fileKindSchema } from '#cli/schemas/manifests/fields.ts';
import { checkFieldsSchema } from '#cli/schemas/manifests/checks.ts';
import { GROUPS, TOOL_KINDS, CHECK_RUNS } from '#cli/config/manifests.ts';
import { SETTING_TYPES, REASON_DESCRIPTIONS } from '#cli/config/settings/fields.ts';
import { settingOriginSchema, removedConfigurationSchema } from '#cli/schemas/settings/fields.ts';

export const doctorToolSchema = toolInspectionSchema.extend({
    kind: z.enum(TOOL_KINDS).meta({
        description: '`program` for a program that gspot runs, or `package` for a package that another tool loads.',
    }),
});

export const ciStateSchema = z.strictObject({
    enabled: z.boolean().meta({ description: 'Whether `ci.enabled` lets gspot write the CI workflow.' }),
    provider: z.enum(CI_PROVIDERS).nullable().meta({
        description: 'The CI provider, such as `github`, or `null` when gspot finds none.',
    }),
    file: z.string().nullable().meta({
        description: 'The workflow file that gspot writes, or `null` when `ci.enabled` is off.',
    }),
});

export const doctorReportSchema = z.strictObject({
    submodules: z.string().array().meta({ description: 'Submodule paths, whose contents gspot does not read.' }),
    tools: doctorToolSchema.array().meta({
        description:
            'Each tool that the selected configurations use on this system, and the program of each `[[command_check]]` and of its fix. A tool that mise installs appears only when one of its checks runs on this system and has files to read.',
    }),
    environments: z.string().array().meta({
        description: 'Project environments that a check needs and that are missing.',
    }),
    hooks: z
        .strictObject({
            ready: z.boolean().meta({
                description: 'Whether the Git hooks run gspot. It is `true` when `hooks.enabled` is off.',
            }),
            tool: z.string().nullable().meta({
                description:
                    '`gspot` when the hooks of gspot are installed, or the kinds of the other installed hooks, such as `husky` or `pre-commit`, joined by commas. It is `null` when `hooks.enabled` is off or no hook is installed.',
            }),
            lines: z.string().array().meta({ description: 'What to do about the hooks, or empty.' }),
        })
        .meta({ description: 'The state of the Git hooks.' }),
    ci: ciStateSchema.meta({ description: 'The state of the CI workflow.' }),
    ruleFileCount: z.int().meta({ description: 'The number of rule files for coding agents.' }),
    pin: z.string().nullable().meta({ description: 'The gspot version that the repository pins, or `null`.' }),
});

const [onCheckSchema, skippedCheckSchema] = checkStateSchema.options;

const listedCheckShape = {
    check: z.string().meta({ description: 'The check ID.' }),
    scope: z.string().meta({ description: 'The path of the scope that runs the check, or empty for the root.' }),
};

const listedCheckSchema = z.discriminatedUnion('status', [
    onCheckSchema.extend(listedCheckShape),
    skippedCheckSchema.extend(listedCheckShape),
]);

export const configurationsListSchema = z.strictObject({
    selected: z
        .strictObject({
            name: z.string().meta({ description: 'The name of the configuration.' }),
            checks: listedCheckSchema.array().meta({ description: 'Its checks in each scope that selects it.' }),
        })
        .array()
        .meta({ description: 'Each selected configuration.' }),
    removed: removedConfigurationSchema.array().meta({ description: 'Each removed configuration.' }),
    available: z
        .strictObject({
            name: z.string().meta({ description: 'The name of the configuration.' }),
            description: z.string().meta({ description: 'What the configuration checks.' }),
        })
        .array()
        .meta({ description: 'Each configuration that you can add.' }),
});

const reasonRequirementSchema = z.enum(Object.keys(REASON_DESCRIPTIONS) as Array<keyof typeof REASON_DESCRIPTIONS>);

export const settingsListSchema = z.strictObject({
    settings: z
        .strictObject({
            setting: z.string().meta({ description: 'The key, such as `limits.max_file_lines`.' }),
            value: z.unknown().optional().meta({ description: 'The value, when a default or `gspot.toml` gives one.' }),
            source: settingOriginSchema.meta({ description: 'Where the value comes from.' }),
            reasonFor: reasonRequirementSchema.optional().meta({
                description: 'The change of the setting that needs a reason, such as `raising`, when one does.',
            }),
            scope: z.string().meta({ description: 'The path of the scope, or empty for the root.' }),
        })
        .array()
        .meta({ description: 'Each setting of each scope.' }),
});

export const settingExplanationSchema = z.strictObject({
    setting: z.string().meta({ description: 'The key, such as `limits.max_file_lines`.' }),
    type: z.enum(SETTING_TYPES).meta({ description: 'The kind of value, such as `number`.' }),
    description: z.string().meta({ description: 'What the setting changes.' }),
    default: z.unknown().meta({ description: 'The default, or `null` when the setting has none.' }),
    defaultAll: z.unknown().meta({ description: 'The default at level `all`, or `null`.' }),
    languageDefaults: z.record(z.string(), z.unknown()).nullable().meta({
        description: 'The default per language, or `null`.',
    }),
    reasonFor: reasonRequirementSchema.nullable().meta({ description: 'The change that needs a reason, or `null`.' }),
    scopes: z
        .strictObject({
            scope: z.string().meta({ description: 'The path of the scope, or empty for the root.' }),
            default: z.unknown().optional().meta({ description: 'The default in the scope.' }),
            value: z.unknown().optional().meta({ description: 'The value in the scope, when it has one.' }),
            source: settingOriginSchema.optional().meta({ description: 'Where the value comes from.' }),
            readBy: z.string().array().optional().meta({
                description: 'The checks that read the setting in the scope, each with a note when it has one.',
            }),
            reason: z.string().optional().meta({ description: 'The reason that `gspot.toml` gives for the value.' }),
        })
        .array()
        .meta({ description: 'Each scope of the setting.' }),
});

// Zod refuses pick on an object with refinements, such as ignoreSchema, so the explain fields pick from its shape.
const ignoreFieldsSchema = z.strictObject(ignoreSchema.shape);

export const checkIgnoreSchema = ignoreFieldsSchema.pick({ rule: true, paths: true, reason: true }).extend({
    command: z.string().meta({ description: 'The `gspot unignore` command that deletes the ignore.' }),
});

export const checkExplanationSchema = z.strictObject({
    check: z.string().meta({ description: 'The ID, such as `python/ruff`.' }),
    configuration: z.string().nullable().meta({ description: 'The configuration of a shipped check, or `null`.' }),
    command: z.string().array().readonly().nullable().meta({
        description: 'The command of a `[[command_check]]`, or `null`.',
    }),
    paths: z.string().array().readonly().nullable().meta({
        description: 'The paths of a `[[command_check]]`, or `null`.',
    }),
    stage: z.string().meta({ description: 'The stage that runs the check, such as `commit`.' }),
    level: z.string().meta({ description: 'The level that turns the check on, `basic` or `all`.' }),
    summary: z.string().meta({ description: 'What the check looks for.' }),
    why: z.string().meta({ description: 'Why it matters.' }),
    help: z.string().meta({ description: 'How to fix a finding.' }),
    condition: checkFieldsSchema.shape.when.unwrap().nullable().meta({
        description: 'What must hold for the check to run, or `null`.',
    }),
    crashPattern: z.string().nullable().meta({ description: 'The output that marks a crash of the tool, or `null`.' }),
    runInCopy: z
        .boolean()
        .nullable()
        .meta({ description: 'Whether the check runs on a copy of the files, or `null`.' }),
    minVersions: z.record(z.string(), z.string()).meta({
        description: 'The oldest version of each runtime or tool that the check needs.',
    }),
    turnOff: z
        .strictObject({
            paths: z.string().nullable().meta({
                description:
                    'The `gspot ignore` command that turns the check off for some paths, or `null` for `gspot/weakenings`.',
            }),
            rule: z.string().nullable().meta({
                description: 'The `gspot ignore` command that turns off one lint rule, or `null`.',
            }),
        })
        .meta({ description: 'The `gspot ignore` commands that turn the check off.' }),
    settingNames: z.string().array().meta({ description: 'The settings that change the check.' }),
    ruleFiles: z.string().array().meta({ description: 'The rule files that describe what the check enforces.' }),
    selected: z.boolean().nullable().meta({
        description: 'Whether a scope selects the configuration of the check, or `null`.',
    }),
    ignores: checkIgnoreSchema.array().meta({ description: 'The ignores of `gspot.toml` that name the check.' }),
});

export const lintRuleExplanationSchema = z.strictObject({
    tool: z.string().nullable().meta({ description: 'The tool that reports the rule, or `null`.' }),
    rule: z.string().meta({ description: 'The ID, such as `no-console`.' }),
    check: z.string().meta({ description: 'The check that runs the rule.' }),
    page: z.string().nullable().meta({ description: 'The link to its documentation, or `null`.' }),
    description: z.string().nullable().meta({ description: 'What the rule looks for, or `null`.' }),
    why: z.string().nullable().meta({ description: 'Why the rule matters, or `null`.' }),
    fix: z.string().nullable().meta({ description: 'How to fix a finding, or `null`.' }),
    example: z.string().nullable().meta({ description: 'An example of what the rule reports, or `null`.' }),
    explanation: z.string().nullable().meta({
        description: 'With `--verbose`, the explanation of the tool, and otherwise `null`.',
    }),
    turnOff: z
        .strictObject({
            everywhere: z.string().meta({ description: 'The `gspot ignore` command that turns the rule off.' }),
            paths: z.string().nullable().meta({
                description:
                    'The `gspot ignore` command that turns the rule off for some paths, or `null` for `gspot/weakenings`, because each of its findings sits on `gspot.toml`.',
            }),
        })
        .meta({ description: 'The `gspot ignore` commands that turn the rule off.' }),
    changeOptions: z.string().nullable().meta({
        description:
            'The `gspot set` command that changes the options of the rule, or `null`. When two settings write the options, the field names both commands.',
    }),
});

export const configurationExplanationSchema = z.strictObject({
    name: z.string().meta({ description: 'The name that `gspot add` takes, such as `nextjs`.' }),
    group: z.enum(GROUPS).meta({ description: 'The kind of configuration, such as `framework`.' }),
    title: z.string().meta({ description: 'The display name, such as `Next.js`.' }),
    description: z.string().meta({ description: 'What the configuration checks.' }),
    requires: z.string().array().meta({ description: 'The configurations that it needs.' }),
    tools: z.string().array().meta({ description: 'Its tools, each with its version when it pins one.' }),
    checks: z
        .strictObject({
            check: z.string().meta({ description: 'The check ID.' }),
            stage: z.string().meta({ description: 'The stage that runs the check.' }),
        })
        .array()
        .meta({ description: 'Its checks.' }),
    settingNames: z.string().array().meta({ description: 'The settings that it adds.' }),
    ruleFiles: z.string().array().meta({ description: 'Its rule files in your repository.' }),
    alwaysSelected: z.boolean().meta({ description: 'Whether gspot selects it in every repository.' }),
    removed: z
        .strictObject({
            scope: z.string().meta({ description: 'The path of the scope, or empty for the root.' }),
            reason: z.string().meta({ description: 'Why the scope removes it.' }),
            command: z.string().meta({ description: 'The `gspot add` command that undoes the removal.' }),
        })
        .array()
        .meta({ description: 'Each scope that removes it.' }),
});

const pathCheckShape = {
    runs: z
        .enum(CHECK_RUNS)
        .meta({ description: 'Whether the path selects individual files, the whole scope, or the whole repository.' }),
    check: z.string().meta({ description: 'The check ID.' }),
    stage: z.string().meta({ description: 'The stage that runs the check.' }),
    configuration: z.string().optional().meta({
        description: 'The configuration that ships the check. A `[[command_check]]` has none.',
    }),
};

export const pathExplanationSchema = z.strictObject({
    path: z.string().meta({ description: 'The path from the root of the repository.' }),
    scope: z.string().meta({ description: 'The path of the scope that holds the path, or empty for the root.' }),
    fileKind: fileKindSchema.meta({ description: '`source`, `generated`, `vendored`, or `binary`.' }),
    fileKindOrigin: z.string().meta({ description: 'What set `fileKind`.' }),
    tags: z.string().array().meta({
        description: 'The file types that gspot reads the file as, such as `typescript` or `shell`.',
    }),
    configurations: z.string().array().meta({ description: 'The selected configurations that check it.' }),
    checks: z
        .discriminatedUnion('status', [onCheckSchema.extend(pathCheckShape), skippedCheckSchema.extend(pathCheckShape)])
        .array()
        .meta({ description: 'The checks that this path can start.' }),
    ignores: ignoreFieldsSchema
        .pick({ check: true, rule: true, reason: true })
        .array()
        .meta({ description: 'The ignores that cover it.' }),
    unchecked: z.string().nullable().meta({ description: 'Why no check reads it, or `null`.' }),
    remedy: z.string().nullable().meta({ description: 'What to do about it, or `null`.' }),
});
