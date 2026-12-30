import { STRICT_COMPILER_OPTIONS } from '#tests/config/setup/languages.ts';
import { SANDBOX_PACKAGES, NPM_INSTALL_FLAGS } from '#tests/config/setup/sandboxes.ts';
import { ANSWER_MODULE, COMPONENT_TSCONFIG } from '#tests/config/integration/general.ts';

// astro
export const ASTRO_PAGE = `---
const title: string = 'Home';
---

<h1>{title}</h1>
<img src="logo.png" alt="The logo" />
`;
export const ASTRO_PAGE_PATH = 'src/pages/index.astro';

// expo
export const EXPO_APP_CONFIG_FINDING = {
    file: 'package.json',
    line: 1,
    rule: 'failed-check',
    message:
        "Check for app config fields that may not be synced in a non-CNG project This project contains native project folders but also has native configuration properties in app.json, indicating it is configured to use Prebuild. When the android/ios folders are present, if you don't run prebuild in your build pipeline, the following properties will not be synced: android.",
} as const;
export const EXPO_SANDBOX = {
    configurations: ['expo'],
    // Expo Doctor compares the installed peers with the current patch of the SDK.
    json: {
        'package.json': {
            name: 'example',
            version: '1.0.0',
            private: true,
            dependencies: { expo: `~${SANDBOX_PACKAGES.expo}`, react: '19.3.0', 'react-native': '~0.88.1' },
        },
        'app.json': { expo: { name: 'Example', slug: 'example', android: { package: 'com.example.app' } } },
    },
    commands: [['npm', 'install', ...NPM_INSTALL_FLAGS]],
    files: { 'android/build.gradle': '' },
} as const;

// react
export const CLEAN_COMPONENT = `// A test component.
import type { ReactNode } from 'react';

/**
Greets one person by name, or a guest when the name is blank.

@param props display text for the visitor
@param props.name name of the visitor, shown inside the paragraph
@returns a paragraph addressed to the visitor
*/
export function Greeting({ name }: Readonly<{ name: string }>): ReactNode {
    const trimmed = name.trim();
    const shown = trimmed === '' ? 'guest' : trimmed;
    return <p>Hello, {shown}</p>;
}
`;
const COUNTER = `// A test component.
import { useState, type ReactNode } from "react";

/**
Counts, some of the time.

@param props display controls for this component
@param props.isOn whether the counter is visible
@returns the current total in a paragraph
*/
export function Counter({ isOn }: Readonly<{ isOn: boolean }>): ReactNode {
    if (isOn) {
        const [count] = useState(0);
        return <p>{count}</p>;
    }
    return <p>off</p>;
}
`;
export const REACT_SAMPLE = {
    check: 'javascript/eslint',
    files: { 'src/Counter.tsx': COUNTER },
    expected: { file: 'src/Counter.tsx', rule: 'react-hooks/rules-of-hooks', line: 13 },
    corrected: {
        files: {
            'src/Counter.tsx': CLEAN_COMPONENT.replace('function Greeting', 'function Counter'),
        },
    },
} as const;
export const WEB_TSCONFIG = {
    compilerOptions: {
        ...STRICT_COMPILER_OPTIONS,
        module: 'ESNext',
        moduleResolution: 'Bundler',
        jsx: 'react-jsx',
        lib: ['DOM', 'ES2022'],
    },
    include: ['src'],
} as const;

// svelte
export const CLEAN_SVELTE = `<script lang="ts">
    const { name }: { name: string } = $props();
</script>

<p>{name}</p>
`;
export const SVELTE_CASES = [
    {
        check: 'javascript/eslint',
        files: {
            'src/SharedPolicy.svelte': `<script lang="ts">
function shout(text: string): string { return text.toUpperCase(); }
</script>
<p>{shout('hello')}</p>
`,
        },
        expected: { file: 'src/SharedPolicy.svelte', rule: 'gspot/no-trivial-functions', line: 2 },
        corrected: {
            files: {
                'src/SharedPolicy.svelte': `<script lang="ts">
const answer = 42;
</script>
<p>{answer}</p>
`,
            },
        },
    },
    {
        check: 'svelte/svelte-check',
        files: {
            'src/Product.svelte': `<script lang="ts">
    const { source }: { source: string } = $props();
</script>

<img src={source} />
`,
        },
        expected: { file: 'src/Product.svelte', rule: 'a11y_missing_attribute', line: 5 },
        corrected: {
            files: {
                'src/Product.svelte': `<script lang="ts">
    const { source }: { source: string } = $props();
</script>

<img src={source} alt="The product" />
`,
            },
        },
    },
    {
        check: 'css/stylelint',
        files: {
            'src/Card.svelte': `<p class="card">card</p>

<style>
    :global(.card) {
        color: #ggg;
    }
</style>
`,
        },
        expected: { file: 'src/Card.svelte', rule: 'declaration-property-value-no-unknown', line: 5 },
        corrected: {
            files: {
                'src/Card.svelte': `<p class="card">card</p>

<style>
    :global(.card) {
        color: #abc;
    }
</style>
`,
            },
        },
    },
] as const;
export const SVELTE_SANDBOX = {
    configurations: ['typescript', 'svelte', 'css', 'format'],
    json: { 'tsconfig.json': COMPONENT_TSCONFIG },
    files: {
        'src/answer.ts': ANSWER_MODULE,
        'src/Greeting.svelte': CLEAN_SVELTE,
    },
} as const;

// vue
export const VUE_CASES = [
    {
        check: 'javascript/eslint',
        files: {
            'src/SharedPolicy.vue': `<script setup lang="ts">
function shout(text: string): string { return text.toUpperCase(); }
</script>

<template>
    <p>{{ shout('hello') }}</p>
</template>
`,
        },
        expected: {
            file: 'src/SharedPolicy.vue',
            rule: 'gspot/no-trivial-functions',
            line: 2,
        },
        corrected: {
            files: {
                'src/SharedPolicy.vue': `<script setup lang="ts">
const answer = 42;
</script>
<template><p>{{ answer }}</p></template>
`,
            },
        },
    },
    {
        check: 'css/stylelint',
        files: {
            'src/Card.vue': `<template>
    <p class="card"><span class="title">card</span></p>
</template>

<style scoped>
.card :deep(.title) {
    color: #ggg;
    background-color: v-bind(themeColor);
}
</style>
`,
        },
        expected: {
            file: 'src/Card.vue',
            rule: 'declaration-property-value-no-unknown',
            line: 7,
        },
        corrected: {
            files: {
                'src/Card.vue': `<template>
    <p class="card"><span class="title">card</span></p>
</template>

<style scoped>
.card :deep(.title) {
    color: #abc;
    background-color: v-bind(themeColor);
}
</style>
`,
            },
        },
    },
    {
        check: 'vue/vue-tsc',
        files: {
            'src/Count.vue': `<script setup lang="ts">
const count: number = 'one';
</script>

<template>
    <p>{{ count }}</p>
</template>
`,
        },
        expected: {
            file: 'src/Count.vue',
            rule: 'TS2322',
            line: 2,
        },
        corrected: {
            files: {
                'src/Count.vue': `<script setup lang="ts">
const count: number = 1;
</script>

<template>
    <p>{{ count }}</p>
</template>
`,
            },
        },
    },
] as const;
export const VUE_SANDBOX = {
    configurations: ['typescript', 'vue', 'css'],
    json: { 'tsconfig.json': COMPONENT_TSCONFIG },
    files: {
        'src/answer.ts': ANSWER_MODULE,
        'src/env.d.ts': "import 'vue';\n",
        'src/UserGreeting.vue': `<script setup lang="ts">
defineProps<{ name: string }>();
</script>

<template>
    <p>{{ name }}</p>
</template>
`,
    },
} as const;
