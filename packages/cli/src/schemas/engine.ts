import { z } from 'zod';
import { MISSING_KINDS } from '#cli/config/system.ts';
import { ignoreSchema } from '#cli/schemas/settings/file.ts';
import { checkStageSchema } from '#cli/schemas/manifests/checks.ts';
import { CHECK_STATUSES, COMPARED_CONTENTS, REPORTED_SKIP_CAUSES } from '#cli/config/engine.ts';

const knipSymbolSchema = z.object({
    name: z.string().min(1),
    namespace: z.string().optional(),
    line: z.int().positive().optional(),
    col: z.int().positive().optional(),
});

const ownersSchema = z.object({ name: z.string() });

export const knipOutputSchema = z.strictObject({
    issues: z
        .strictObject({
            file: z.string().min(1),
            owners: ownersSchema.array().optional(),
            binaries: knipSymbolSchema.array().optional(),
            catalog: knipSymbolSchema.array().optional(),
            catalogReferences: knipSymbolSchema.array().optional(),
            cycles: knipSymbolSchema.array().min(1).array().optional(),
            dependencies: knipSymbolSchema.array().optional(),
            devDependencies: knipSymbolSchema.array().optional(),
            duplicates: knipSymbolSchema.array().min(1).array().optional(),
            enumMembers: knipSymbolSchema.array().optional(),
            exports: knipSymbolSchema.array().optional(),
            files: knipSymbolSchema.array().optional(),
            namespaceMembers: knipSymbolSchema.array().optional(),
            nsExports: knipSymbolSchema.array().optional(),
            nsTypes: knipSymbolSchema.array().optional(),
            optionalPeerDependencies: knipSymbolSchema.array().optional(),
            types: knipSymbolSchema.array().optional(),
            unlisted: knipSymbolSchema.array().optional(),
            unresolved: knipSymbolSchema.array().optional(),
        })
        .array(),
});

const positionSchema = z.object({
    line: z.int().positive(),
    col: z.int().positive(),
});

const messageSchema = z.object({ message: z.string().min(1) });

const spanSchema = z.object({ file: z.string().min(1), start: positionSchema });

const errorTypeSchema = z.union([z.string(), z.tuple([z.string(), z.unknown()])]);

const errorSchema = z.object({
    code: z.int(),
    type: errorTypeSchema,
    message: z.string().min(1),
    path: z.string().min(1).optional(),
    spans: spanSchema.array().optional(),
});

export const semgrepOutputSchema = z.object({
    results: z
        .object({
            check_id: z.string().min(1),
            path: z.string().min(1),
            start: positionSchema,
            extra: messageSchema,
        })
        .array(),
    errors: errorSchema.array(),
});

const valeAlertSchema = z.object({
    Line: z.int().positive(),
    Span: z.tuple([z.int().positive(), z.int().positive()]),
    Check: z.string().min(1),
    Message: z.string().min(1),
});

export const valeOutputSchema = z.record(z.string().min(1), valeAlertSchema.array());

const osvEventSchema = z.object({ fixed: z.string().min(1).optional() });

const osvRangeSchema = z.object({ events: osvEventSchema.array().default([]) });

const osvAffectedSchema = z.object({
    package: z.object({ name: z.string() }).optional(),
    ranges: osvRangeSchema.array().default([]),
});

const osvAdvisorySchema = z.object({
    id: z.string().min(1),
    summary: z.string().min(1).optional(),
    affected: osvAffectedSchema.array().default([]),
});

const osvGroupSchema = z.object({ ids: z.tuple([z.string().min(1)], z.string().min(1)) });

const osvSourceSchema = z.object({ path: z.string().min(1) });

export const osvPackageSchema = z.object({
    package: z.object({ name: z.string().min(1), version: z.string(), ecosystem: z.string().optional() }),
    vulnerabilities: osvAdvisorySchema.array().default([]),
    groups: osvGroupSchema.array().default([]),
    license_violations: z.string().array().default([]),
});

const osvScannerResultSchema = z.object({
    source: osvSourceSchema,
    packages: osvPackageSchema.array().default([]),
});

export const osvScannerReportSchema = z.object({ results: osvScannerResultSchema.array().default([]) });

export const reportedTypoSchema = z.object({
    type: z.literal('typo'),
    path: z.string().min(1),
    line_num: z.int().positive().optional(),
    byte_offset: z.int().nonnegative(),
    typo: z.string().min(1),
    corrections: z.string().array().nullable(),
});

const skipCauseSchema = z.enum(REPORTED_SKIP_CAUSES).meta({
    description:
        'Why a skipped check did not run. It is `level` when the check runs only at level `all`, `system` when the operating system cannot run it, and `setting` when a setting that it needs is empty. It is `condition` when the repository does not meet its condition, such as no TypeScript for `vue/vue-tsc`, and `ignore` when an ignore turns it off. It is `replaced` when another check runs in its place, such as `nextjs/tsc` for `typescript/tsc`, or when the run of an enclosing scope covers it. It is `no-files` when no file of the run matches it.',
});

export const checkStateSchema = z.discriminatedUnion('status', [
    z.strictObject({
        status: z.literal('on').meta({
            description: '`on` when the check runs, or `skipped` when it does not, for the reason in `cause`.',
        }),
    }),
    z.strictObject({ status: z.literal('skipped'), cause: skipCauseSchema }),
]);

export const findingSchema = z.strictObject({
    check: z.string().meta({ description: 'The check that reported the finding.' }),
    file: z
        .string()
        .meta({ description: 'The file of the finding, or empty for a finding without a place in a file.' }),
    message: z.string().meta({ description: 'What the finding is about.' }),
    fixable: z.boolean().meta({ description: 'Whether `gspot check --fix` fixes it.' }),
    explain: z.string().optional().meta({ description: 'The command that explains its check or lint rule.' }),
    diff: z.string().optional().meta({
        description: 'With `--verbose`, the unified diff of a `gspot/generated-files` finding.',
    }),
    line: z.int().optional().meta({ description: 'The line in the file, counted from `1`.' }),
    column: z.int().optional().meta({ description: 'The column in the line, counted from `1`.' }),
    rule: z.string().optional().meta({ description: 'The lint rule.' }),
    fingerprint: z.string().optional().meta({
        description:
            'The ID of this one finding, from `gspot/weakenings`, `supabase/storage-policies`, `postgres/foreign-key-indexes`, the Postgres checks of a function, the Gitleaks checks, and a `[[command_check]]` that sets `fingerprint` in `output.fields`. `gspot ignore --rule` also takes it.',
    }),
    help: z.string().optional().meta({
        description: 'How to fix this finding, when it differs from the `help` of its check.',
    }),
});

export const reportedCheckSchema = z.strictObject({
    check: z.string().meta({ description: 'The check ID, such as `python/ruff`.' }),
    scope: z.string().meta({ description: 'The path of the scope that the check ran in, or empty for the root.' }),
    status: z.enum(CHECK_STATUSES).meta({
        description:
            'How the check ended. It is `passed` when the check found nothing, `failed` when it reported findings, and `skipped` when it did not run, for the reason in `cause`. It is `missing` when the check needs a tool, an environment, or a service that is missing or stopped, and `error` when it stopped on an error. Then the run did not finish: it exits with code `2`, and `note` says why or what to do. It is `canceled` when a signal stopped the check, and the run exits with the code of that signal.',
    }),
    missing: z.enum(MISSING_KINDS).optional().meta({
        description:
            'What a `missing` check needs. It is `tool` for a tool that is not installed or does not start, `environment` for a project environment or project dependencies that are not installed, and `service` for a service that is stopped, such as the Docker daemon or the local Supabase database.',
    }),
    fileCount: z.int().meta({
        description: 'The number of selected input paths. A project command can read other files in its scope.',
    }),
    files: z.string().array().readonly().optional().meta({
        description: 'The files that the check read, for a check that lists them.',
    }),
    duration: z.number().meta({ description: 'The run time of the check in milliseconds.' }),
    findings: findingSchema.array().readonly().meta({ description: 'The findings of the check.' }),
    help: z.string().optional().meta({ description: 'How to fix its findings.' }),
    note: z.string().optional().meta({ description: 'Why the check was skipped, or why it did not finish.' }),
    stack: z.string().optional().meta({
        description:
            'With `--verbose`, the error message and the stack trace of a check that stopped on an internal error.',
    }),
    cause: skipCauseSchema.optional(),
    fixCommand: z.string().optional().meta({ description: 'The `gspot check --fix` command that fixes them.' }),
    rerun: z.string().optional().meta({ description: 'The command that runs only this check again.' }),
    command: z.string().array().readonly().optional().meta({
        description: 'With `--verbose`, the command line that gspot ran.',
    }),
});

const fixedFilesFields = {
    check: z.string().meta({ description: 'The check that the fixer belongs to.' }),
    changed: z.string().array().meta({ description: 'The files that the fixer changed.' }),
};

export const fixResultSchema = z.union([
    z.strictObject({
        ...fixedFilesFields,
        status: z.enum(['changed', 'unchanged', 'skipped']).meta({
            description:
                'What the fixer did. It is `changed` when it changed files, `unchanged` when it changed none, and `skipped` when it did not run. It is `failed` when it stopped on an error, and `canceled` when a signal stopped it.',
        }),
    }),
    z.strictObject({
        ...fixedFilesFields,
        status: z.enum(['failed', 'canceled']),
        note: z.string().meta({ description: 'Why a `failed` or `canceled` fixer stopped.' }),
    }),
]);

export const fixReportSchema = z.strictObject({
    results: fixResultSchema.array().meta({ description: 'The result of each fixer.' }),
    changed: z.string().array().meta({ description: 'The files that the fixes changed.' }),
    broken: z.string().array().meta({
        description: 'Files that gspot left unchanged because a fix would introduce a syntax error.',
    }),
    conflicted: z.string().array().meta({
        description: 'The files with merge-conflict markers, which the fixers skipped.',
    }),
});

export const runReportSchema = z.strictObject({
    notes: z.string().array(),
    comparison: z
        .strictObject({
            content: z.enum(COMPARED_CONTENTS).meta({
                description:
                    'The files that the run read: `index` for the staged files of `--staged`, `working-tree` for the files that `--base` compares, and `commit` for a pushed commit.',
            }),
            reference: z.string().meta({
                description:
                    'The Git tree of the index for `--staged`, the revision that `--base` names, or the hash of the pushed commit.',
            }),
        })
        .nullable()
        .meta({ description: 'What a run with `--staged`, `--base`, or `--hook pre-push` read, or `null`.' }),
    fixes: fixReportSchema.nullable().meta({ description: 'What a `--fix` run changed, or `null` for another run.' }),
    version: z.string(),
    stages: checkStageSchema
        .array()
        .readonly()
        .meta({ description: 'The stages that ran, such as `commit` and `push`.' }),
    started: z.string().meta({ description: 'Start time as an ISO 8601 timestamp.' }),
    duration: z.number().meta({ description: 'Elapsed run time in milliseconds.' }),
    checks: reportedCheckSchema.array().readonly().meta({
        description:
            'The result of each planned check, with its findings. A check that no file selects appears only with `--verbose`.',
    }),
    skippedCount: z.partialRecord(skipCauseSchema, z.int()).readonly().meta({
        description: 'The number of skipped checks for each `cause`, the checks that no file selects included.',
    }),
    ignores: ignoreSchema.array().readonly().meta({ description: 'The ignores of `gspot.toml` in effect.' }),
    unstagedChanges: z.int().meta({
        description:
            'The number of staged files whose unstaged edits a run with `--staged` left out, or `0` for another run.',
    }),
    partial: z.boolean().meta({
        description: 'Whether the run selected only staged files, changed files, or named paths.',
    }),
    failed: z.string().array().readonly().meta({
        description: 'The checks that failed or stopped with an error, and the checks whose fixer failed.',
    }),
    exitCode: z.int(),
});
