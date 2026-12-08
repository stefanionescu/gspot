import type { z } from 'astro/zod';
import type { IntegrationSlug } from '#docs/types/pages.ts';
import type { integrationPageSchema } from '#docs/config/integrations.ts';

// integration pages
// The long form adds the commit timeline and the rule file. The checks are the ones the window lists, in its order.
export const INTEGRATION_PAGES = {
    typescript: {
        runs: 'ESLint, the TypeScript compiler, Knip, and Prettier, pinned and wired into your hooks.',
        reads: 'your tsconfig and `package.json`',
        settings: { configurations: ['typescript', 'vitest'], tables: { format: { indent_width: 2 } } },
        checks: [
            'javascript/eslint',
            'typescript/tsconfig',
            'format/prettier',
            'typescript/tsc',
            'javascript/knip',
            'javascript/import-cycles',
        ],
        longForm: {
            message: 'Add order export',
            findings: [
                {
                    file: 'src/orders.ts:42',
                    check: 'javascript/eslint',
                    rule: '@typescript-eslint/no-floating-promises',
                    message:
                        'Promises must be awaited, end with a call to .catch, end with a call to .then with a rejection handler or be explicitly marked as ignored with the `void` operator.',
                },
                {
                    file: 'src/orders/csv.ts:18',
                    check: 'javascript/eslint',
                    rule: '@typescript-eslint/no-explicit-any',
                    message: 'Unexpected any. Specify a different type.',
                },
            ],
            ruleFile: 'TYPESCRIPT.md',
            changes: 'TypeScript code',
        },
    },
    javascript: {
        runs: 'ESLint with the gspot plugin, Knip, an import cycle check, and Prettier, pinned and wired into your hooks.',
        reads: 'your `package.json`',
        settings: { configurations: ['javascript'], tables: { format: { indent_width: 2 } } },
        checks: [
            'javascript/eslint',
            'format/prettier',
            'javascript/tsc',
            'javascript/knip',
            'javascript/import-cycles',
        ],
    },
    python: {
        runs: 'Ruff, basedpyright, pydoclint, and deptry, pinned and wired into your hooks.',
        reads: 'your `pyproject.toml` and Ruff settings',
        settings: {
            configurations: ['python', 'pytest'],
            tables: { format: { print_width: 88 }, python: { docstring_convention: 'google' } },
        },
        checks: [
            'python/ruff',
            'python/ruff-format',
            'python/pydoclint',
            'python/basedpyright',
            'python/deptry',
            'pytest/tests',
        ],
        longForm: {
            message: 'Add order report',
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
            ruleFile: 'PYTHON.md',
            changes: 'Python code',
        },
    },
    swift: {
        runs: 'SwiftLint, SwiftFormat, Periphery, and the Swift compiler, pinned and wired into your hooks.',
        reads: 'your `Package.swift` and Xcode project',
        settings: { configurations: ['swift', 'xcode'] },
        checks: [
            'swift/swiftlint',
            'swift/swiftformat',
            'xcode/entitlements',
            'xcode/app-transport-security',
            'swift/build',
            'swift/tests',
        ],
        longForm: {
            message: 'Show order history',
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
            ruleFile: 'SWIFT.md',
            changes: 'Swift code',
        },
    },
    postgres: {
        runs: 'SQLFluff, Squawk, and the gspot checks of migration order, row level security, and grants, wired into your hooks.',
        reads: 'your migrations folder',
        settings: { configurations: ['sql', 'postgres'], tables: { postgres: { client_schemas: ['public'] } } },
        checks: [
            'sql/sqlfluff',
            'postgres/squawk',
            'postgres/migration-order',
            'postgres/edited-migrations',
            'postgres/row-level-security',
            'postgres/grants',
        ],
        longForm: {
            message: 'Create orders table',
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
            ruleFile: 'POSTGRES.md',
            changes: 'Postgres migrations',
        },
    },
    supabase: {
        runs: 'Deno lint and type checks for Edge Functions, storage and JWT checks, and every Postgres check, wired into your hooks.',
        reads: 'your `supabase/config.toml`',
        settings: {
            configurations: ['typescript', 'sql', 'postgres', 'supabase'],
            tables: { postgres: { client_schemas: ['public'] } },
        },
        checks: [
            'supabase/storage-policies',
            'supabase/verify-jwt',
            'supabase/service-role-key',
            'supabase/deno-lint',
            'supabase/deno-check',
            'supabase/stale-types',
        ],
        docs: 'reference',
        longForm: {
            message: 'Add refund webhook',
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
            ruleFile: 'SUPABASE.md',
            changes: 'Supabase migrations, storage, and Edge Functions',
        },
    },
    nextjs: {
        runs: 'ESLint with the Next.js and React plugins, a type check after Next.js writes its types, and Prettier, pinned and wired into your hooks.',
        reads: 'your `package.json` and `next.config`',
        settings: {
            configurations: ['typescript', 'nextjs', 'react', 'react-dom'],
            tables: { format: { indent_width: 2 }, javascript: { import_extension: 'extensionless' } },
        },
        checks: [
            'javascript/eslint',
            'format/prettier',
            'typescript/tsconfig',
            'react-dom/react-versions',
            'nextjs/tsc',
            'javascript/knip',
        ],
        longForm: {
            message: 'Add order export',
            findings: [
                {
                    file: 'app/orders/page.tsx:27',
                    check: 'javascript/eslint',
                    rule: '@next/next/no-img-element',
                    message:
                        'Using `<img>` could result in slower LCP and higher bandwidth. Consider using `<Image />` from `next/image` or a custom image loader to automatically optimize images.',
                },
                {
                    file: 'app/orders/export-button.tsx:14',
                    check: 'javascript/eslint',
                    rule: 'react-hooks/exhaustive-deps',
                    message:
                        "React Hook useEffect has a missing dependency: 'orderId'. Either include it or remove the dependency array.",
                },
            ],
            ruleFile: 'NEXTJS.md',
            changes: 'a Next.js application',
        },
    },
    react: {
        runs: 'ESLint with the React Hooks, React Refresh, eslint-react, and jsx-a11y plugins, and Prettier, pinned and wired into your hooks.',
        reads: 'your `package.json`',
        settings: {
            configurations: ['typescript', 'react', 'react-dom', 'vitest'],
            tables: { format: { indent_width: 2 }, javascript: { import_extension: 'extensionless' } },
        },
        checks: ['javascript/eslint', 'format/prettier', 'react-dom/react-versions', 'typescript/tsc', 'vitest/tests'],
    },
    astro: {
        runs: 'astro check, the Astro ESLint and Prettier plugins, and accessibility rules, pinned and wired into your hooks.',
        reads: 'your `package.json` and `astro.config`',
        settings: {
            configurations: ['typescript', 'astro', 'css'],
            tables: { format: { indent_width: 2 }, javascript: { import_extension: 'extensionless' } },
        },
        checks: ['javascript/eslint', 'format/prettier', 'css/stylelint', 'astro/astro-check', 'typescript/tsc'],
    },
    svelte: {
        runs: 'svelte-check, the Svelte ESLint plugin and parser, and the Svelte Prettier plugin, pinned and wired into your hooks.',
        reads: 'your `package.json` and `svelte.config`',
        settings: {
            configurations: ['typescript', 'svelte', 'css'],
            tables: { format: { indent_width: 2 }, javascript: { import_extension: 'extensionless' } },
        },
        checks: ['javascript/eslint', 'format/prettier', 'css/stylelint', 'svelte/svelte-check', 'javascript/knip'],
    },
    vue: {
        runs: 'vue-tsc, the Vue ESLint plugin and parser, and Vue accessibility rules, pinned and wired into your hooks.',
        reads: 'your `package.json`',
        settings: {
            configurations: ['typescript', 'vue', 'css'],
            tables: { format: { indent_width: 2 }, javascript: { import_extension: 'extensionless' } },
        },
        checks: ['javascript/eslint', 'format/prettier', 'css/stylelint', 'vue/vue-tsc', 'javascript/knip'],
    },
    django: {
        runs: 'Ruff, basedpyright, and six Semgrep rules for Django request handling, pinned and wired into your hooks.',
        reads: 'your `pyproject.toml`',
        settings: { configurations: ['python', 'django', 'pytest'], tables: { format: { print_width: 88 } } },
        checks: ['python/ruff', 'python/ruff-format', 'python/basedpyright', 'security/semgrep', 'pytest/tests'],
    },
    fastapi: {
        runs: 'Ruff with the FastAPI rules, basedpyright, and three Semgrep rules, pinned and wired into your hooks.',
        reads: 'your `pyproject.toml`',
        settings: { configurations: ['python', 'fastapi', 'pytest'], tables: { format: { print_width: 88 } } },
        checks: ['python/ruff', 'python/ruff-format', 'python/basedpyright', 'security/semgrep', 'pytest/tests'],
    },
    docker: {
        runs: 'Hadolint, Trivy, and checks of Compose files and .dockerignore, pinned and wired into your hooks.',
        reads: 'your Dockerfiles and Compose files',
        settings: { configurations: ['docker'] },
        checks: [
            'docker/hadolint',
            'docker/instructions',
            'docker/service-security',
            'docker/dockerignore',
            'docker/compose',
            'docker/trivy-config',
        ],
        docs: 'reference',
    },
    'github-actions': {
        runs: 'actionlint, zizmor, and ShellCheck on each run block, pinned and wired into your hooks.',
        reads: 'your workflows in `.github/workflows/`',
        settings: { configurations: ['github-actions'] },
        checks: ['github-actions/actionlint', 'github-actions/zizmor', 'github-actions/workflow-shape'],
        docs: 'reference',
    },
} as const satisfies Record<IntegrationSlug, z.input<typeof integrationPageSchema>>;
