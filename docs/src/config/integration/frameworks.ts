// framework pages
export const FRAMEWORK_PAGES = {
    astro: {
        lead: 'Lint component markup with ESLint and run `astro check` for type errors before you push.',
        detects: '`.astro` files or an Astro dependency',
        settings: { configurations: ['typescript', 'astro', 'css'], tables: { format: { indent_width: 2 } } },
        checks: ['javascript/eslint', 'format/prettier', 'css/stylelint', 'astro/astro-check', 'typescript/tsc'],
    },
    django: {
        lead: 'Find unsafe redirects and file paths with Semgrep. Run Ruff and basedpyright on the Python code.',
        detects: 'Django in your dependencies',
        packageManager: 'mise',
        settings: {
            configurations: ['python', 'django', 'pytest'],
            tables: { format: { print_width: 88 }, python: { docstring_convention: 'google' } },
        },
        checks: ['python/ruff', 'python/ruff-format', 'python/basedpyright', 'security/semgrep', 'pytest/tests'],
    },
    expo: {
        lead: 'Find packages that do not match the Expo SDK and catch private environment variables in app code.',
        detects: '`expo` in your dependencies',
        settings: { configurations: ['typescript', 'expo'] },
        checks: ['javascript/eslint', 'format/prettier', 'typescript/tsconfig', 'typescript/tsc', 'expo/expo-doctor'],
    },
    express: {
        lead: 'Find routes that put request data into SQL queries or send stack traces to clients.',
        detects: '`express` in your dependencies',
        settings: { configurations: ['express'] },
        checks: ['javascript/eslint', 'format/prettier', 'javascript/knip'],
    },
    fastapi: {
        lead: 'Find missing route parameters, debug settings, and error responses that expose exception text.',
        detects: 'FastAPI in your dependencies',
        packageManager: 'mise',
        settings: { configurations: ['python', 'fastapi', 'pytest'], tables: { format: { print_width: 88 } } },
        checks: ['python/ruff', 'python/ruff-format', 'python/basedpyright', 'security/semgrep', 'pytest/tests'],
    },
    flask: {
        lead: 'Catch unsafe redirects and find settings that send session cookies over plain HTTP.',
        detects: 'Flask in your dependencies',
        packageManager: 'mise',
        settings: { configurations: ['python', 'flask', 'pytest'], tables: { format: { print_width: 88 } } },
        checks: ['python/ruff', 'python/ruff-format', 'python/basedpyright', 'security/semgrep', 'pytest/tests'],
    },
    nestjs: {
        lead: 'Find missing providers, misconfigured decorators, and routes that bypass interceptors.',
        detects: '`nest-cli.json` or an `@nestjs/core` dependency',
        settings: { configurations: ['nestjs'] },
        checks: ['javascript/eslint', 'format/prettier', 'typescript/tsconfig', 'typescript/tsc'],
    },
    nextjs: {
        lead: 'Generate route types, check components, and catch build settings that hide errors.',
        detects: '`next` in your dependencies',
        settings: {
            configurations: ['nextjs'],
            tables: { format: { indent_width: 2, print_width: 100, semicolons: false } },
        },
        checks: [
            'javascript/eslint',
            'format/prettier',
            'typescript/tsconfig',
            'react-dom/react-versions',
            'nextjs/tsc',
            'javascript/knip',
        ],
    },
    react: {
        lead: 'Catch invalid hook calls, missing list keys, and mismatched React and React DOM versions.',
        detects: 'React in your dependencies',
        relatedConfigurations: ['react-dom'],
        settings: {
            configurations: ['typescript', 'react', 'react-dom', 'css', 'vitest'],
            tables: { format: { indent_width: 2 } },
        },
        checks: ['javascript/eslint', 'format/prettier', 'react-dom/react-versions', 'typescript/tsc', 'vitest/tests'],
    },
    'react-native': {
        lead: 'Find lists that draw every row at once and layouts that ignore screen rotation.',
        detects: '`react-native` in your dependencies',
        settings: { configurations: ['typescript', 'react-native'] },
        checks: ['javascript/eslint', 'format/prettier', 'typescript/tsconfig', 'typescript/tsc'],
    },
    svelte: {
        lead: 'Lint components with ESLint and catch compiler, accessibility, and type errors with `svelte-check`.',
        detects: '`.svelte` files or a Svelte dependency',
        settings: { configurations: ['typescript', 'svelte', 'css'], tables: { format: { indent_width: 2 } } },
        checks: ['javascript/eslint', 'format/prettier', 'css/stylelint', 'svelte/svelte-check', 'javascript/knip'],
    },
    vue: {
        lead: 'Lint templates with ESLint and check component types with `vue-tsc` before you push.',
        detects: '`.vue` files or a Vue dependency',
        settings: { configurations: ['typescript', 'vue', 'css'], tables: { format: { indent_width: 2 } } },
        checks: ['javascript/eslint', 'format/prettier', 'css/stylelint', 'vue/vue-tsc', 'javascript/knip'],
    },
};

// framework timelines
export const FRAMEWORK_TIMELINES = {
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
    expo: {
        message: 'Connect the app to the orders API',
        fix: 'Use `process.env.EXPO_PUBLIC_API_URL` for the public address. Keep credentials on the server.',
        findings: [
            {
                file: 'src/api.ts:4',
                check: 'javascript/eslint',
                rule: 'gspot/no-client-environment',
                message:
                    'A client module may read only public environment variables (EXPO_PUBLIC_*, NODE_ENV). Keep private configuration in a server-only module.',
            },
        ],
    },
    express: {
        message: 'Look up an order',
        fix: 'Pass the order ID as a query parameter and log the stack trace on the server.',
        findings: [
            {
                file: 'src/orders.js:12',
                check: 'javascript/eslint',
                rule: 'gspot/restricted-syntax',
                message:
                    'Request data goes into the SQL text of a database call, which allows SQL injection. Pass the value as a query parameter.',
            },
            {
                file: 'src/orders.js:16',
                check: 'javascript/eslint',
                rule: 'gspot/restricted-syntax',
                message:
                    'A stack trace in an API response leaks implementation details. Log it on the server, and return a generic message.',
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
    flask: {
        message: 'Set up login sessions',
        fix: 'Serve the app over HTTPS and set `SESSION_COOKIE_SECURE` to `True`.',
        findings: [
            {
                file: 'app.py:8',
                check: 'security/semgrep',
                rule: 'gspot.flask.insecure-setting',
                message:
                    'This setting turns off CSRF protection, or lets the session cookie travel over plain HTTP or reach page scripts. Leave it on.',
            },
        ],
    },
    nestjs: {
        message: 'Return an order from the controller',
        fix: 'Remove `@Res()` and return the order from the controller method.',
        findings: [
            {
                file: 'src/orders.controller.ts:14',
                check: 'javascript/eslint',
                rule: 'gspot/restricted-syntax',
                message:
                    'Taking the response object turns off interceptors and the return value. Return the value, or pass { passthrough: true }.',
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
    'react-native': {
        message: 'Show the order history',
        fix: 'Pass the orders to `FlatList` and use the order ID as the key for each row.',
        findings: [
            {
                file: 'src/Orders.tsx:21',
                check: 'javascript/eslint',
                rule: 'gspot/restricted-syntax',
                message: 'A ScrollView renders every row at once. Render a list that grows through FlatList.',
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
};
