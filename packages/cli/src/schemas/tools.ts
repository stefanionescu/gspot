import { z } from 'zod';
import { TOOL_STATES } from '#cli/config/tools/programs.ts';

const uvIndexSchema = z.looseObject({ url: z.string(), default: z.boolean().optional() });

export const uvSettingsSchema = z.looseObject({
    'index-url': z.string().optional(),
    'extra-index-url': z.string().array().optional(),
    'find-links': z.string().array().optional(),
    index: uvIndexSchema.array().optional(),
});

export const uvProjectSettingsSchema = z.object({
    tool: z
        .object({
            uv: uvSettingsSchema.default({}),
        })
        .default({ uv: {} }),
});

export const miseToolSourcesSchema = z.object({ source: z.object({ path: z.string() }).optional() }).array();

export const npmReleaseSchema = z.looseObject({ time: z.record(z.string(), z.string()) });

export const pypiReleaseSchema = z.looseObject({
    urls: z.looseObject({ upload_time_iso_8601: z.string() }).array(),
});

export const ruleExplanationSchema = z.object({
    description: z.string().exactOptional(),
    url: z.string().exactOptional(),
    why: z.string().exactOptional(),
    fix: z.string().exactOptional(),
    example: z.string().exactOptional(),
    explanation: z.string().exactOptional(),
});

export const ruleDocumentationSchema = z.object({
    docs: ruleExplanationSchema.exactOptional(),
    url: z.string().exactOptional(),
});

export const valeRuleSchema = z.object({ message: z.string(), link: z.string().optional() });

export const ruffRuleSchema = z.object({
    name: z.string(),
    summary: z.string(),
    explanation: z.string(),
});

export const ruffRuleListSchema = z.array(z.object({ code: z.string() }));

const installedRuleSchema = z.object({ description: z.string().optional() });

export const installedRulesSchema = z.object({
    properties: z.record(z.string(), installedRuleSchema),
});

export const toolInspectionSchema = z.strictObject({
    name: z.string().meta({ description: 'The name of the tool.' }),
    state: z.enum(TOOL_STATES).meta({
        description:
            'The state of the tool. It is `ok` when its version meets the pin, `newer` when it is newer than the pin, and `outdated` when it is older than the oldest version that gspot accepts. It is `missing` when gspot finds no program, `system` for a program of the system that gspot pins no version for, and `error` when gspot cannot read its version.',
    }),
    want: z.string().optional().meta({ description: 'The version that gspot pins.' }),
    found: z.string().optional().meta({ description: 'The version that gspot found.' }),
    path: z.string().optional().meta({
        description: 'The absolute path of the program that gspot found, or of the `package.json` of an npm package.',
    }),
    help: z.string().optional().meta({ description: 'How to install or fix the tool.' }),
    note: z.string().optional().meta({ description: 'A note about the tool, such as why gspot cannot use it.' }),
    minimumVersion: z.string().optional().meta({ description: 'The oldest version that gspot accepts.' }),
});

export const installResultSchema = z.strictObject({
    installed: z.string().array().meta({
        description: 'Actions taken to install or repair tools and hooks. A readiness check adds no entry.',
    }),
    missing: z
        .string()
        .array()
        .meta({ description: 'What stays missing after the install, with what to do about it.' }),
    notes: z.string().array(),
    steps: z.string().array().readonly().array().readonly().meta({
        description:
            'Commands run by the install steps, in start order, as argument lists. The setup preview lists planned changes separately.',
    }),
});
