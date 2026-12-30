import { z } from 'astro/zod';
import { CLI_REFERENCE } from '@gspothq/cli/reference';
import type { IntegrationSlug } from '#docs/types/pages.ts';
import { LANGUAGE_PAGES, LANGUAGE_TIMELINES } from '#docs/config/integration/languages.ts';
import { FRAMEWORK_PAGES, FRAMEWORK_TIMELINES } from '#docs/config/integration/frameworks.ts';

// integration page schema
// Each page names configurations, checks, and package managers by the names that the CLI ships, so a renamed one fails
// the build.
const checkIdSchema = z.enum(CLI_REFERENCE.checks.map(({ check }) => check.id));
const configurationNameSchema = z.enum(CLI_REFERENCE.configurations.map(({ name }) => name));
const findingSchema = z.object({ file: z.string(), check: checkIdSchema, rule: z.string(), message: z.string() });
const settingValueSchema = z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]);
const settingsTableSchema = z.record(z.string(), settingValueSchema);
const settingsTablesSchema = z.record(z.string(), settingsTableSchema);
export const integrationPageSchema = z.object({
    lead: z.string(),
    detects: z.string(),
    // A page can also cover a companion configuration, such as react-dom for React.
    relatedConfigurations: z.array(configurationNameSchema).default([]),
    // The install pills show this package manager first. A project without a package.json adds gspot through mise.
    packageManager: z.enum(CLI_REFERENCE.setup.map(({ name }) => name)).optional(),
    settings: z.object({
        level: z.literal('all').optional(),
        configurations: z.array(configurationNameSchema).nonempty(),
        tables: settingsTablesSchema.default({}),
    }),
    checks: z.array(checkIdSchema).nonempty(),
    timeline: z.object({ message: z.string(), fix: z.string(), findings: z.array(findingSchema).nonempty() }),
    featuredRules: z.array(z.string()).default([]),
});

// integration pages
// The checks appear in this order below each example of gspot.toml.
export const INTEGRATION_PAGES = {
    ...LANGUAGE_PAGES,
    ...FRAMEWORK_PAGES,
    postgres: {
        lead: 'Review migration order, privileges, and row security before applying schema changes.',
        detects: 'a PostgreSQL dependency such as `pg`',
        relatedConfigurations: ['sql'],
        settings: {
            level: 'all',
            configurations: ['sql', 'postgres'],
            tables: { postgres: { client_schemas: ['public'] } },
        },
        checks: [
            'sql/sqlfluff',
            'postgres/squawk',
            'postgres/migration-order',
            'postgres/migration-dependencies',
            'postgres/edited-migrations',
            'postgres/row-level-security',
            'postgres/grants',
        ],
    },
    cloudflare: {
        lead: 'Find missing response headers, invalid redirects, and Worker types that no longer match your Wrangler configuration.',
        detects: 'a Wrangler configuration or a `wrangler` dependency',
        settings: { configurations: ['cloudflare'] },
        checks: ['cloudflare/headers', 'cloudflare/redirects', 'cloudflare/stale-types'],
    },
    supabase: {
        lead: 'Review Auth hook permissions, Storage policies, and token verification for Edge Functions.',
        detects: '`supabase/config.toml`',
        settings: {
            level: 'all',
            configurations: ['typescript', 'sql', 'postgres', 'supabase'],
            tables: { postgres: { client_schemas: ['public'] } },
        },
        checks: [
            'supabase/storage-policies',
            'supabase/hook-dependencies',
            'supabase/verify-jwt',
            'supabase/service-role-key',
            'supabase/deno-lint',
            'supabase/deno-check',
            'postgres/row-level-security',
        ],
    },
    docker: {
        lead: 'Lint Dockerfiles and review Compose settings such as privileged access and socket mounts.',
        detects: 'Dockerfiles and Compose files',
        settings: { configurations: ['docker'] },
        checks: [
            'docker/hadolint',
            'docker/instructions',
            'docker/service-security',
            'docker/dockerignore',
            'docker/compose',
            'docker/trivy-config',
        ],
    },
    'github-actions': {
        lead: 'Catch workflow syntax errors and review action versions and token permissions before you commit.',
        detects: 'workflows in `.github/workflows/`',
        settings: { configurations: ['github-actions'] },
        checks: ['github-actions/actionlint', 'github-actions/zizmor', 'github-actions/workflow-shape'],
    },
} as const satisfies Record<IntegrationSlug, Omit<z.input<typeof integrationPageSchema>, 'timeline'>>;

// integration timelines
// Each timeline shows findings from one hook and the retry after the fix.
export const INTEGRATION_TIMELINES = {
    ...LANGUAGE_TIMELINES,
    ...FRAMEWORK_TIMELINES,
    postgres: {
        message: 'Create orders table',
        fix: 'Enable row level security and grant only the permissions the app needs.',
        findings: [
            {
                file: 'db/migrations/20261204_orders.sql:3',
                check: 'postgres/row-level-security',
                rule: 'row-security',
                message: 'public.orders does not have row level security enabled.',
            },
            {
                file: 'db/migrations/20261204_orders.sql:14',
                check: 'postgres/grants',
                rule: 'grant-all',
                message: 'GRANT ALL gives every privilege, present and future; name the privileges.',
            },
        ],
    },
    cloudflare: {
        message: 'Move the order history page',
        fix: 'Set `X-Content-Type-Options: nosniff` under `/*` and use `301` for the permanent redirect.',
        findings: [
            {
                file: 'public/_headers:1',
                check: 'cloudflare/headers',
                rule: 'missing-header',
                message: 'The block for /* sets no valid x-content-type-options header.',
            },
            {
                file: 'public/_redirects:3',
                check: 'cloudflare/redirects',
                rule: 'syntax',
                message: 'Use a supported Cloudflare redirect status instead of 999.',
            },
        ],
    },
    supabase: {
        message: 'Add refund webhook',
        fix: 'Document how the function verifies the webhook signature. Remove the privileged key from the app.',
        findings: [
            {
                file: 'supabase/config.toml:48',
                check: 'supabase/verify-jwt',
                rule: 'verify-jwt',
                message:
                    'This function skips the JWT check. Say why on this line, such as a signed webhook or a public endpoint.',
            },
            {
                file: 'src/lib/admin.ts:3',
                check: 'supabase/service-role-key',
                rule: 'service-role-key',
                message:
                    'This file names a privileged Supabase key, which bypasses row level security, outside the paths allowed to hold it.',
            },
        ],
    },
    docker: {
        message: 'Add the API image',
        fix: 'Use `npm ci` and remove the Docker socket mount.',
        findings: [
            {
                file: 'Dockerfile:7',
                check: 'docker/instructions',
                rule: 'lockfile-install',
                message:
                    'This install can rewrite the lockfile. Use `npm ci`, or the frozen or locked flag of the tool.',
            },
            {
                file: 'compose.yaml:12',
                check: 'docker/service-security',
                rule: 'docker-socket',
                message: 'Do not mount the Docker socket. A process that reads it controls the host.',
            },
        ],
    },
    'github-actions': {
        message: 'Add the test workflow',
        fix: 'Pin the runner image and pass the input through an environment variable.',
        findings: [
            {
                file: '.github/workflows/test.yml:9',
                check: 'github-actions/workflow-shape',
                rule: 'latest-runner',
                message: 'Pin a runner image, such as `ubuntu-24.04`.',
            },
            {
                file: '.github/workflows/test.yml:21',
                check: 'github-actions/workflow-shape',
                rule: 'run-expression',
                message: 'Pass this expression through the `env` of the step, and read it as a quoted shell variable.',
            },
        ],
    },
} as const satisfies Record<IntegrationSlug, z.input<typeof integrationPageSchema>['timeline']>;
