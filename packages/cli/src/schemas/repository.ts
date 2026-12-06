import { z } from 'zod';
import semver from 'semver';
import { GIT_MODES } from '#cli/config/repository/files.ts';
import { configTableSchema } from '#cli/schemas/parsers.ts';
import { LINT_COMMAND_FIXES } from '#cli/config/repository/setup.ts';
import { PACKAGE_MANAGERS } from '#cli/config/repository/projects.ts';
import { PUSH_SKIP_CAUSES } from '#cli/config/repository/revisions.ts';

export const gitFileSchema = z.object({
    mode: z.enum(GIT_MODES),
    hash: z.string(),
    path: z.string(),
});

export const gitIndexFileSchema = gitFileSchema.extend({
    stage: z.coerce.number(),
});

const exactVersionSchema = z
    .string()
    .refine((value) => semver.valid(value) !== null, 'Package manager version must be exact.');

export const packageManagerPinSchema = z.strictObject({
    name: z.enum(PACKAGE_MANAGERS),
    version: z.string().optional(),
});

export const packageManagerSchema = packageManagerPinSchema.extend({
    version: exactVersionSchema,
});

export const miseToolsSchema = z.looseObject({
    tools: configTableSchema.default({}),
});

const preCommitHooksSchema = z
    .looseObject({
        id: z.string(),
        entry: z.string().optional(),
        language: z.string().optional(),
    })
    .array();

const preCommitReposSchema = z.looseObject({ hooks: preCommitHooksSchema.catch([]) }).array();

export const preCommitConfigSchema = z.looseObject({ repos: preCommitReposSchema.catch([]) });

const lintCommandSourceSchema = z.enum(Object.keys(LINT_COMMAND_FIXES) as Array<keyof typeof LINT_COMMAND_FIXES>);

export const lintCommandSchema = z.strictObject({
    file: z.string().meta({ description: 'The file that holds the command.' }),
    line: z.int().meta({ description: 'The line of the command in that file.' }),
    source: lintCommandSourceSchema.meta({
        description:
            'What holds the command: a `script`, a `mise-task`, a `ci` step, a Git `hook`, a `lint-staged` or `pre-commit` entry, a `dependency`, or the `settings` of a tool.',
    }),
    command: z.string().meta({ description: 'The command, or what the line holds.' }),
    tool: z.string().meta({ description: 'The tool that gspot runs in its place.' }),
    fix: z.string().meta({ description: 'What to do about the command.' }),
});

export const pushSkipSchema = z.strictObject({
    ref: z.string().meta({ description: 'The pushed ref.' }),
    hash: z.string().meta({
        description:
            'The commit that the ref points to. A `deleted ref` has a hash of zeros, and a `non-commit object` has the hash of that object.',
    }),
    reason: z.enum(PUSH_SKIP_CAUSES).meta({ description: 'Why gspot skips the ref, such as `deleted ref`.' }),
});

export const workspaceGlobsSchema = z.object({ packages: z.string().array().optional() });
