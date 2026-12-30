// component styles
export const COMPONENT_STYLE_SUPPRESSIONS = [
    {
        path: 'Note.vue',
        source: `<template>
  <p class="note">Text.</p>
</template>
<style>
/* stylelint-disable-next-line color-no-invalid-hex */
.note { color: #ggg; }
/* stylelint-disable-next-line color-no-invalid-hex -- The legacy theme keeps this color. */
.note { border-color: #hhh; }
</style>
`,
        line: 5,
    },
    {
        path: 'Note.svelte',
        source: `<p class="note">Text.</p>
<style lang="scss">
$accent: #ggg;
// stylelint-disable-next-line color-no-invalid-hex
.note { color: $accent; }
// stylelint-disable-next-line color-no-invalid-hex -- The legacy theme keeps this color.
.note { border-color: #hhh; }
</style>
`,
        line: 4,
    },
    {
        path: 'Note.astro',
        source: `---
const title = 'Note';
---
<p class="note">{title}</p>
<style>
/* stylelint-disable-next-line color-no-invalid-hex */
.note { color: #ggg; }
/* stylelint-disable-next-line color-no-invalid-hex -- The legacy theme keeps this color. */
.note { border-color: #hhh; }
</style>
`,
        line: 6,
    },
    {
        path: 'Email.vue',
        source: `<template>
  <p class="note">Text.</p>
</template>
<!--[if !mso]><!-->
<style>
/* stylelint-disable-next-line color-no-invalid-hex */
.note { color: #ggg; }
/* stylelint-disable-next-line color-no-invalid-hex -- The legacy theme keeps this color. */
.note { border-color: #hhh; }
</style>
<!--<![endif]-->
`,
        line: 6,
    },
    {
        path: 'Opener.vue',
        source: `<style lang="scss">
$accent: #ggg;
// see /* here
/* stylelint-disable-next-line color-no-invalid-hex */
.note { border-color: #hhh; }
</style>
`,
        line: 4,
    },
] as const;

// JavaScript comments
export const JSX_COMMENTS = [
    'const element = <div title="// eslint-disable no-alert">',
    '// eslint-disable no-console',
    '{/* eslint-disable no-debugger */}',
    '</div>;',
    '// eslint-disable-next-line no-alert',
    'alert(element);',
].join('\n');
export const QUOTED_ESLINT_COMMENTS = [
    String.raw`const apostrophe = "I am Sid\'s example"; // eslint-disable-line no-console`,
    'const template = `',
    '// eslint-disable-next-line no-alert',
    '// marker: Sample text is not a directive.',
    '`;',
    'const ordinary = "// marker: This is sample text.";',
    '// eslint-disable-next-line no-alert -- reason: External callback owns this call.',
    'alert(ordinary);',
    'function empty() { /* eslint-disable no-console */ }',
    'const nested = `${(() => { // eslint-disable-line no-alert',
    'return 1; })()}`;',
    '// marker: Required external interface.',
    'const active = 1;',
].join('\n');

// limits
export const LIMIT_SUPPRESSION_CASES = [
    {
        configuration: 'javascript',
        name: 'complexity',
        file: 'source.js',
        directive: '// eslint-disable-next-line complexity -- reason: The external interface fixes this statement.',
        code: 'console.log(1);',
        rule: 'eslint-limit',
    },
    {
        configuration: 'javascript',
        name: 'all ESLint rules',
        file: 'source.js',
        directive: '// eslint-disable-next-line  -- reason: The external interface fixes this statement.',
        code: 'console.log(1);',
        rule: 'eslint-all',
    },
    {
        configuration: 'python',
        name: 'C901',
        file: 'source.py',
        directive: '# ruff: noqa: C901 # reason: The external interface fixes this statement.',
        code: 'print(1)',
        rule: 'ruff-limit',
    },
    {
        configuration: 'python',
        name: 'all Ruff rules',
        file: 'source.py',
        directive: '# ruff: noqa # reason: The external interface fixes this statement.',
        code: 'print(1)',
        rule: 'ruff-all',
    },
    {
        configuration: 'swift',
        name: 'cyclomatic_complexity',
        file: 'Source.swift',
        directive: '// swiftlint:disable cyclomatic_complexity // reason: The external interface fixes this statement.',
        code: 'let value = 1',
        rule: 'swiftlint-limit',
    },
    {
        configuration: 'swift',
        name: 'closure_body_length',
        file: 'Source.swift',
        directive: '// swiftlint:disable:next closure_body_length - reason: a b',
        code: 'let value = 1',
        rule: 'swiftlint-limit',
    },
    {
        configuration: 'swift',
        name: 'all',
        file: 'Source.swift',
        directive: '// swiftlint:disable all // reason: The external interface fixes this statement.',
        code: 'let value = 1',
        rule: 'swiftlint-all',
    },
] as const;

// suppression syntax
export const CONDITIONAL_SUPPRESSION = {
    path: 'emails/reminder.html',
    source: `<!doctype html>
<html lang="en">
<head><title>Reminder</title></head>
<body>
<!--[if !mso]><!-->
<!-- html-validate-disable-next no-inline-style -->
<div style="color: red;">Shown outside Outlook.</div>
<!--<![endif]-->
</body>
</html>
`,
    line: 6,
} as const;
const ESLINT_SUPPRESSIONS = [
    ['// Example eslint-disable-next-line no-console', false],
    ['// eslint-disable no-console', false],
    [
        `/** Documentation
 * eslint-disable no-console
 */`,
        false,
    ],
    ['// eslint-disable-next-line no-console', true],
    [
        `/*
 eslint-disable no-console
 */`,
        true,
    ],
    ['/*eslint-disable no-console*/', true],
    ['// eslint-disable-next-line*/', false],
    ['/*eslint-disable-unknown*/', false],
] as const;
const HTML_VALIDATE_SUPPRESSIONS = [
    ['<!-- Example html-validate-disable wcag/h37 -->', false],
    ['<!-- html-validate-disable-unknown wcag/h37 -->', false],
    ['<!--html-validate-disable wcag/h37-->', true],
    [
        `<!--
html-validate-disable wcag/h37
-->`,
        true,
    ],
    ['<!-- [html-validate-disable wcag/h37] -->', true],
] as const;
const STYLELINT_SUPPRESSIONS = [
    ['/*stylelint-disable*/', true],
    ['/* Example stylelint-disable color-no-invalid-hex */', false],
    ['/* stylelint-disable-unknown color-no-invalid-hex */', false],
    [
        `/*
 stylelint-disable color-no-invalid-hex
*/`,
        true,
    ],
    [
        `/**
 * stylelint-disable color-no-invalid-hex
 */`,
        false,
    ],
    ['/* STYLELINT-DISABLE color-no-invalid-hex */', false],
] as const;
export const SUPPRESSION_SYNTAX_CASES = [
    {
        name: 'ESLint',
        configuration: 'javascript',
        extension: 'js',
        form: 'eslint',
        rows: ESLINT_SUPPRESSIONS,
        body: 'console.log(1);',
    },
    {
        name: 'Stylelint',
        configuration: 'css',
        extension: 'css',
        form: 'stylelint',
        rows: STYLELINT_SUPPRESSIONS,
        body: 'a { color: #ggg; }',
    },
    {
        name: 'HTML Validate',
        configuration: 'html',
        extension: 'html',
        form: 'html-validate',
        rows: HTML_VALIDATE_SUPPRESSIONS,
        body: '<img src="sample.png">',
    },
] as const;
