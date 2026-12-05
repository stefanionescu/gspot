import { z } from 'zod';
import { pushSkipSchema } from '#cli/schemas/repository.ts';
import { installResultSchema } from '#cli/schemas/tools.ts';
import { initPlanSchema, generatedFilesSchema } from '#cli/schemas/generation.ts';
import { findingSchema, runReportSchema, reportedCheckSchema } from '#cli/schemas/engine.ts';

import {
    doctorReportSchema,
    settingsListSchema,
    pathExplanationSchema,
    checkExplanationSchema,
    configurationsListSchema,
    settingExplanationSchema,
    lintRuleExplanationSchema,
    configurationExplanationSchema,
} from '#cli/schemas/commands/lookup.ts';

export const installReportSchema = generatedFilesSchema.extend({
    ...installResultSchema.shape,
    summary: z.string().meta({ description: 'One sentence about the result.' }),
});

export const settingsEditReportSchema = generatedFilesSchema.extend({
    changed: z.boolean().meta({ description: 'Whether the command changed `gspot.toml`.' }),
    summary: z.string().meta({ description: 'One sentence about the result.' }),
});

export const pushReportSchema = z.strictObject({
    canceled: z
        .strictObject({
            pendingRefs: z.string().array().meta({ description: 'The pushed refs that the run did not reach.' }),
        })
        .nullable()
        .meta({ description: 'The refs left when a signal stopped the run, or `null`.' }),
    revisions: z
        .strictObject({
            hash: z.string().meta({ description: 'The commit that gspot checked.' }),
            refs: z.string().array().meta({ description: 'The pushed refs whose newest commit it is.' }),
            commits: z.string().array().meta({ description: 'The pushed commits up to it.' }),
            shallow: z.boolean().meta({
                description: 'Whether those commits reach the edge of a shallow clone, so the list can miss some.',
            }),
            report: runReportSchema.meta({ description: 'The report of the check of the commit.' }),
        })
        .array()
        .meta({ description: 'One entry for each commit that gspot checked.' }),
    skipped: pushSkipSchema.array().meta({ description: 'The pushed refs that gspot skips, such as a deleted ref.' }),
    exitCode: z.int(),
});

export const scanCategorySchema = z.strictObject({
    name: z.string().meta({ description: 'The category, such as `Secrets`.' }),
    count: z.int().meta({ description: 'The number of findings in the category.' }),
    rules: z
        .strictObject({
            check: z.string().meta({ description: 'The check that reports the rule.' }),
            rule: z.string().meta({ description: 'The lint rule, or empty for a check that names no rule.' }),
            count: z.int().meta({ description: 'The number of findings of the rule.' }),
        })
        .array()
        .meta({ description: 'The five rules with the most findings, largest first.' }),
    examples: findingSchema.array().meta({ description: 'Three findings of the largest rule.' }),
});

const toolTimeSchema = z.strictObject({
    name: z.string().meta({ description: 'The tool, or `gspot` for the checks that gspot runs itself.' }),
    seconds: z.number().meta({ description: 'The seconds that its checks ran, added up over the scopes.' }),
});

export const scanReportSchema = z.strictObject({
    totals: z
        .strictObject({
            files: z.int().meta({ description: 'The number of files that the scan read.' }),
            checks: z.int().meta({ description: 'The number of checks that ran.' }),
            findings: z.int().meta({ description: 'The number of findings.' }),
            filesFlagged: z.int().meta({ description: 'The number of files with a finding.' }),
            seconds: z.number().meta({ description: 'The seconds that the scan took.' }),
        })
        .meta({ description: 'The counts of the run.' }),
    categories: scanCategorySchema.array().meta({
        description: 'The findings by category, real problems first, without the formatting findings.',
    }),
    filesToFormat: z.int().meta({ description: 'Number of files that differ from the format that gspot uses.' }),
    notRun: z
        .string()
        .array()
        .meta({ description: 'The checks that did not finish, in one line for each note that says why.' }),
    leftOut: z.string().array().meta({ description: 'The checks that a scan leaves out, because they run your code.' }),
    cost: z
        .strictObject({
            tools: z.int().meta({ description: 'The number of programs that gspot installs.' }),
            megabytes: z.number().meta({ description: 'The megabytes that the tools take in `.gspot/`.' }),
            perTool: toolTimeSchema.array().meta({ description: 'The time of each tool, longest first.' }),
        })
        .meta({ description: 'What the tools cost.' }),
    plan: initPlanSchema.meta({ description: 'What `gspot init` will do.' }),
    settingsText: z.string().meta({ description: 'The text of the `gspot.toml` that init writes.' }),
    nextSteps: z.string().array().meta({ description: 'The commands to run next.' }),
    checks: reportedCheckSchema.array().readonly().meta({
        description: 'The result of every planned check, with every finding.',
    }),
});

export const initReportSchema = generatedFilesSchema.extend({
    ...installResultSchema.shape,
    root: z.string().meta({ description: 'The absolute path of the repository folder.' }),
    plan: initPlanSchema.meta({ description: 'What `init` will do.' }),
    settingsText: z.string().meta({ description: 'The text of the new `gspot.toml`.' }),
});

export const commandJsonSchemas = {
    scan: scanReportSchema,
    init: initReportSchema,
    install: installReportSchema,
    check: runReportSchema,
    prePush: pushReportSchema,
    settingsEdit: settingsEditReportSchema,
    listConfigurations: configurationsListSchema,
    listSettings: settingsListSchema,
    explainCheck: checkExplanationSchema,
    explainLintRule: lintRuleExplanationSchema,
    explainConfiguration: configurationExplanationSchema,
    explainSetting: settingExplanationSchema,
    explainPath: pathExplanationSchema,
    doctor: doctorReportSchema,
};
