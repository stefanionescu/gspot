import type { z } from 'astro/zod';
import type { IntegrationSlug } from '#docs/types/pages.ts';
import type { integrationPageSchema } from '#docs/config/integrations.ts';

// integration timelines
// A timeline shows two findings of one hook in a commit of the stack, then the commit that passed after their fix.
export const INTEGRATION_TIMELINES = {
    typescript: {
        message: 'Add order export',
        fix: 'Await the export and replace `any` with the order type.',
        findings: [
            {
                file: 'src/orders.ts:42',
                check: 'javascript/eslint',
                rule: '@typescript-eslint/no-floating-promises',
                message:
                    'Promises must be awaited, end with a call to .catch, or end with a call to .then with a rejection handler.',
            },
            {
                file: 'src/orders/csv.ts:18',
                check: 'javascript/eslint',
                rule: '@typescript-eslint/no-explicit-any',
                message: 'Unexpected any. Specify a different type.',
            },
        ],
    },
    javascript: {
        message: 'Render order rows',
        fix: 'Render the order as text and handle the failed request.',
        findings: [
            {
                file: 'src/orders/render.js:18',
                check: 'javascript/eslint',
                rule: 'gspot/restricted-syntax',
                message:
                    'Writing HTML into the page allows XSS. Set textContent, create the nodes, or write fixed markup.',
            },
            {
                file: 'src/orders/load.js:31',
                check: 'javascript/eslint',
                rule: 'gspot/no-ignored-catch',
                message: 'Handle this exception, narrow the try body, or explain why an empty catch ignores it.',
            },
        ],
    },
    python: {
        message: 'Add order report',
        fix: 'Pass query values separately and create a fresh list for each call.',
        findings: [
            {
                file: 'app/reports.py:31',
                check: 'python/ruff',
                rule: 'S608',
                message: 'Possible SQL injection vector through string-based query construction',
            },
            {
                file: 'app/reports.py:12',
                check: 'python/ruff',
                rule: 'B006',
                message: 'Do not use mutable data structures for argument defaults',
            },
        ],
    },
    swift: {
        message: 'Show order history',
        fix: 'Unwrap the order safely and remove the exception for arbitrary connections.',
        findings: [
            {
                file: 'Sources/Orders/OrderList.swift:42',
                check: 'swift/swiftlint',
                rule: 'force_unwrapping',
                message: 'Force unwrapping should be avoided',
            },
            {
                file: 'App/Info.plist:31',
                check: 'xcode/app-transport-security',
                rule: 'arbitrary-loads',
                message: 'NSAllowsArbitraryLoads is true, so every host may be reached without TLS.',
            },
        ],
    },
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
    nextjs: {
        message: 'Add order export',
        fix: 'Restore type checks during the build and add `orderId` to the effect dependencies.',
        findings: [
            {
                file: 'next.config.ts:6',
                check: 'javascript/eslint',
                rule: 'gspot/restricted-syntax',
                message: 'This option lets next build pass with errors. Remove it.',
            },
            {
                file: 'app/orders/export-button.tsx:14',
                check: 'javascript/eslint',
                rule: 'react-hooks/exhaustive-deps',
                message:
                    "React Hook useEffect has a missing dependency: 'orderId'. Either include it or remove the dependency array.",
            },
        ],
    },
    react: {
        message: 'Add order list',
        fix: 'Give each row a stable key and move the helper into its own module.',
        findings: [
            {
                file: 'src/orders/OrderList.tsx:14',
                check: 'javascript/eslint',
                rule: '@eslint-react/no-missing-key',
                message: "Missing 'key' for element when rendering list.",
            },
            {
                file: 'src/orders/OrderList.tsx:3',
                check: 'javascript/eslint',
                rule: 'react-refresh/only-export-components',
                message:
                    'Fast refresh only works when a file only exports components. Use a new file to share constants or functions between components.',
            },
        ],
    },
    astro: {
        message: 'Add order page',
        fix: 'Render the value as text and move the export out of the component.',
        findings: [
            {
                file: 'src/pages/orders.astro:18',
                check: 'javascript/eslint',
                rule: 'astro/no-set-html-directive',
                message: '`set:html` can lead to XSS attack.',
            },
            {
                file: 'src/components/OrderCard.astro:4',
                check: 'javascript/eslint',
                rule: 'astro/no-exports-from-components',
                message: 'Exporting values from components is not allowed.',
            },
        ],
    },
    svelte: {
        message: 'Show order notes',
        fix: 'Render the note as text and set the button type.',
        findings: [
            {
                file: 'src/routes/orders/+page.svelte:22',
                check: 'javascript/eslint',
                rule: 'svelte/no-at-html-tags',
                message: '`{@html}` can lead to XSS attack.',
            },
            {
                file: 'src/lib/OrderActions.svelte:9',
                check: 'javascript/eslint',
                rule: 'svelte/button-has-type',
                message: 'Missing an explicit type attribute for button.',
            },
        ],
    },
    vue: {
        message: 'Show order notes',
        fix: 'Render the note as text and read the value from `props` directly.',
        findings: [
            {
                file: 'src/components/OrderNote.vue:4',
                check: 'javascript/eslint',
                rule: 'vue/no-v-html',
                message: "'v-html' directive can lead to XSS attack.",
            },
            {
                file: 'src/components/OrderList.vue:12',
                check: 'javascript/eslint',
                rule: 'vue/no-setup-props-reactivity-loss',
                message:
                    'Getting a value from the `props` in root scope of `<script setup>` will cause the value to lose reactivity.',
            },
        ],
    },
    django: {
        message: 'Add order download',
        fix: 'Redirect to a named route and keep CSRF protection enabled.',
        findings: [
            {
                file: 'orders/views.py:27',
                check: 'security/semgrep',
                rule: 'gspot.django.request-data-in-redirect',
                message:
                    'The redirect target comes from the request, so a link can send users to any site. Redirect only to a URL that url_has_allowed_host_and_scheme accepts.',
            },
            {
                file: 'orders/views.py:41',
                check: 'security/semgrep',
                rule: 'gspot.django.csrf-exempt',
                message:
                    'This view accepts a cross-site request with the cookies of the user. Keep CSRF protection, and send the token from the client.',
            },
        ],
    },
    fastapi: {
        message: 'Add order routes',
        fix: 'List the allowed origins and turn off debug mode.',
        findings: [
            {
                file: 'app/main.py:14',
                check: 'security/semgrep',
                rule: 'gspot.fastapi.cors-wildcard-with-credentials',
                message:
                    'Every origin is allowed together with credentials, so any site reads an authenticated response. List the origins.',
            },
            {
                file: 'app/main.py:8',
                check: 'security/semgrep',
                rule: 'gspot.fastapi.debug-enabled',
                message:
                    'Debug mode returns tracebacks to the client. Read the flag from configuration, off by default.',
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
