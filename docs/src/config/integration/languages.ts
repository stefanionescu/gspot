// language pages
export const LANGUAGE_PAGES = {
    bash: {
        lead: 'Find unquoted variables with ShellCheck and format scripts with shfmt. Spot downloads that ignore HTTP errors.',
        detects: 'shell scripts by their file extension or shebang',
        packageManager: 'mise',
        settings: { configurations: ['bash'], tables: { format: { indent_width: 2 } } },
        checks: ['bash/shellcheck', 'bash/shfmt', 'bash/safety', 'bash/unread-arguments'],
    },
    css: {
        lead: 'Find styles that hide keyboard focus or break layouts when the text direction changes.',
        detects: 'CSS files and Vue, Svelte, or Astro components',
        packageManager: 'mise',
        settings: { configurations: ['css'] },
        checks: ['css/stylelint', 'format/prettier'],
    },
    html: {
        lead: 'Find missing attributes, invalid nesting, and event handlers written directly in HTML.',
        detects: '`.html` and `.htm` files',
        packageManager: 'mise',
        settings: { configurations: ['html'] },
        checks: ['html/html-validate', 'html/inline-scripts', 'format/prettier'],
    },
    javascript: {
        lead: 'Lint files with ESLint, format them with Prettier, and find unused files and exports.',
        detects: 'JavaScript files or `package.json`',
        settings: { configurations: ['javascript'], tables: { format: { indent_width: 2 } } },
        checks: [
            'javascript/eslint',
            'format/prettier',
            'javascript/tsc',
            'javascript/knip',
            'javascript/import-cycles',
        ],
        featuredRules: [
            'Writing HTML into the page allows XSS. Set textContent, create the nodes, or write fixed markup.',
            'fetch() takes its URL from the request, which allows server-side request forgery. Allow only known hosts.',
            'Interpolation in execSync() or exec() allows command injection. Use execFileSync() or execFile() with an argument array.',
            'jwt.decode() does not verify signatures. Use jwt.verify() instead.',
            'The log writes a secret from the environment. Remove the value, or mask it.',
            'An empty-object fallback hides a missing value. Handle the missing case.',
        ],
    },
    markdown: {
        lead: 'Find skipped heading levels, images without alternative text, and syntax errors in code examples.',
        detects: 'Markdown and MDX files',
        packageManager: 'mise',
        settings: { configurations: ['markdown'] },
        checks: ['markdown/markdownlint', 'markdown/fences', 'format/prettier'],
    },
    python: {
        lead: 'Lint and format code with Ruff, check types with basedpyright, and find missing dependencies with deptry.',
        detects: 'Python files or `pyproject.toml`',
        relatedConfigurations: ['pytest'],
        packageManager: 'mise',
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
    },
    sql: {
        lead: 'Use SQLFluff to format queries in your SQL dialect. In PostgreSQL, gspot also checks queries inside functions.',
        detects: '`.sql`, `.pgsql`, and `.psql` files',
        packageManager: 'mise',
        settings: { configurations: ['sql'], tables: { sql: { dialect: 'postgres' } } },
        checks: ['sql/sqlfluff', 'sql/keywords'],
    },
    swift: {
        lead: 'Run SwiftLint and SwiftFormat before a commit and find unused declarations with Periphery.',
        detects: 'Swift files or `Package.swift`',
        relatedConfigurations: ['xcode'],
        packageManager: 'mise',
        settings: { configurations: ['swift', 'xcode'] },
        checks: [
            'swift/swiftlint',
            'swift/swiftformat',
            'swift/security',
            'xcode/app-transport-security',
            'swift/build',
            'swift/tests',
        ],
    },
    typescript: {
        lead: 'Catch type errors, lint staged files with ESLint, and find unused exports with Knip.',
        detects: 'TypeScript files or `tsconfig.json`',
        settings: {
            configurations: ['typescript', 'vitest'],
            tables: { format: { indent_width: 2, print_width: 100 } },
        },
        checks: [
            'javascript/eslint',
            'typescript/tsconfig',
            'format/prettier',
            'typescript/tsc',
            'javascript/knip',
            'javascript/import-cycles',
        ],
    },
};

// language timelines
export const LANGUAGE_TIMELINES = {
    bash: {
        message: 'Download the order report',
        fix: 'Add `--fail` to the curl command and quote the file name.',
        findings: [
            {
                file: 'scripts/report.sh:7',
                check: 'bash/safety',
                rule: 'curl-fail',
                message: 'Pass `--fail`, so that an HTTP error stops the script.',
            },
            {
                file: 'scripts/report.sh:8',
                check: 'bash/shellcheck',
                rule: 'SC2086',
                message: 'Double quote to prevent globbing and word splitting.',
            },
        ],
    },
    css: {
        message: 'Style the order form',
        fix: 'Use `margin-inline-start` and keep the focus outline visible.',
        findings: [
            {
                file: 'styles/form.css:12',
                check: 'css/stylelint',
                rule: 'property-disallowed-list',
                message: 'Disallowed property "margin-left"',
            },
            {
                file: 'styles/form.css:16',
                check: 'css/stylelint',
                rule: 'declaration-property-value-disallowed-list',
                message: 'Disallowed value "none" for property "outline"',
            },
        ],
    },
    html: {
        message: 'Add a cancel button',
        fix: 'Set `type="button"` and attach the click handler with `addEventListener` in a script file.',
        findings: [
            {
                file: 'orders.html:24',
                check: 'html/html-validate',
                rule: 'no-implicit-button-type',
                message: '<button> is missing recommended "type" attribute',
            },
            {
                file: 'orders.html:24',
                check: 'html/inline-scripts',
                rule: 'handler-attribute',
                message: 'The onclick attribute is inline script. Attach the handler from a script file.',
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
    markdown: {
        message: 'Document the order export',
        fix: 'Describe the image and put double quotes around the JSON key.',
        findings: [
            {
                file: 'docs/export.md:5',
                check: 'markdown/markdownlint',
                rule: 'MD045',
                message: 'Images should have alternate text (alt text)',
            },
            {
                file: 'docs/export.md:8',
                check: 'markdown/fences',
                rule: 'syntax',
                message: 'Fix this code example: JSON syntax error: invalid symbol.',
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
    sql: {
        message: 'Look up orders by ID',
        fix: 'Change `ANY($1)` to `ANY ($1)` or run `gspot check --fix`.',
        findings: [
            {
                file: 'queries/orders.sql:3',
                check: 'sql/keywords',
                rule: 'keyword-bracket',
                message: 'Write one space between this keyword and its bracket, and none after ARRAY.',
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
};
