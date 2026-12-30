// environment readers
export const OS_VALUE_SOURCE = 'import os\nVALUE = os.environ["KEY"]\n';
export const PYTHON_ENVIRONMENT_SOURCE = `import os as system
from os import environ as values, getenv as read
first = system.environ["KEY"]
second = system.getenv("KEY")
third = values["KEY"]
fourth = read("KEY")
# system.environ
literal = 'system.getenv("KEY")'
def local(system):
    return system.environ
def bound():
    values = {}
    return values["KEY"]
from unrelated import getenv as other
fifth = other("KEY")
`;
export const PYTHON_READER_SETTINGS = '[structure]\nenvironment_readers = ["environment.py"]\n';

// import rules
export const CATCH_ALL_RULE_TABLES = `[[import_rule]]
name = "all"
paths = ["**"]
`;

// lone files
export const ROUTE_FILE_CASES = [
    {
        framework: 'Next.js',
        configurations: ['typescript', 'react', 'react-dom', 'nextjs'],
        files: {
            'app/about/page.tsx': 'export default function About() { return null; }\n',
            'app/api/health/route.ts': 'export function GET() { return new Response("ok"); }\n',
            'app/lone/widget.tsx': 'export const widget = 1;\n',
        },
        expected: 'app/lone/widget.tsx',
    },
    {
        framework: 'SvelteKit',
        configurations: ['typescript', 'svelte'],
        files: {
            'package.json': '{"name":"example","private":true,"type":"module"}\n',
            'src/routes/users/+page.svelte': '<p>Users</p>\n',
            'src/routes/api/+server.ts': 'export function GET() { return new Response("ok"); }\n',
            'src/lib/cards/Card.svelte': '<p>Card</p>\n',
        },
        expected: 'src/lib/cards/Card.svelte',
    },
] as const;

// long files
// The samples hold blank lines, comment-only lines, and comment markers inside strings, which count as code.
export const CODE_LINE_CASES = [
    {
        language: 'python',
        file: 'source.py',
        text: `"""A module docstring."""

# A comment line.
VALUE = """first
# not a comment
last"""
"""A string after the first statement counts as code."""


class Reader:
    """A class docstring."""

    def read(self):
        """A method docstring."""
        # An indented comment.
        return VALUE
`,
        count: 7,
    },
    {
        language: 'sql',
        file: 'query.sql',
        text: `-- A line comment.
/* A block comment
   that spans lines. */

SELECT '-- not a comment' AS note;

SELECT $$first
-- inside a dollar-quoted string
last$$;
`,
        count: 4,
    },
    {
        language: 'sql',
        file: 'function.sql',
        text: `CREATE FUNCTION app.answer() RETURNS integer LANGUAGE plpgsql AS $$
-- A line comment in the body.
/* A block comment in the body. */
BEGIN RETURN 42; END; $$; DO LANGUAGE plv8 $$
--i;
$$;
`,
        count: 4,
    },
    {
        language: 'bash',
        file: 'run.sh',
        text: String.raw`#!/usr/bin/env bash
# A comment line.

echo "# not a comment"

    # An indented comment.
printf '%s\n' done
`,
        count: 2,
    },
    {
        language: 'typescript',
        file: 'Page.astro',
        text: `---
// A front matter comment.
const title = 'Page';
---
<!-- A markup comment. -->
<h1 title="<!-- not a comment -->">{title}</h1>
{/* An expression comment. */}

<style lang="scss">
$x: 1;
// After a variable. See /* here.
@use "sass:math";
// After a use rule.
@mixin bold { font-weight: bold; }
// After a mixin.
/* A block comment
   on two lines. */
.icon { background: url(//cdn.example.com/icon.png); }
.note::before { content: "// x"; }
</style>
`,
        count: 11,
    },
    {
        language: 'typescript',
        file: 'Note.vue',
        text: `<template>
  <!-- A template comment. -->
  <p class="note">{{ message }}</p>
</template>

<script setup lang="ts">
// A script comment.
const message = '// not a comment';
/* A block
   comment. */
</script>

<style scoped lang="scss">
// A style comment.
.note::after { content: "/* not a comment */"; }
</style>
`,
        count: 9,
    },
    {
        language: 'typescript',
        file: 'Quoted.vue',
        text: `<template>
  <p title="<!--
line two
-->">Text.</p>
</template>
<style>
a { content: "/*"; }
b { color: red; }
c { content: "*/"; }
</style>
`,
        count: 10,
    },
    {
        language: 'typescript',
        file: 'Count.astro',
        text: `---
const count = 1;
---
<p>{/* the count */ count}</p>
<div class="a">text</div>
<span>more</span>
<p>{/* other */}</p>
`,
        count: 7,
    },
    {
        language: 'typescript',
        file: 'Count.svelte',
        text: `<script>
  const count = 1;
</script>
<p>{/* the count */ count}</p>
<div class="a">text</div>
<span>more</span>
<p>{/* other */}</p>
`,
        count: 7,
    },
    {
        language: 'typescript',
        file: 'Nested.astro',
        text: `---
const a = 1;
---
{/*
  <!-- old markup -->
  <p>gone</p>
*/}
<p>{a}</p>
`,
        count: 4,
    },
    {
        language: 'typescript',
        file: 'Empty.astro',
        text: `---
const a = 1;
---
{/*
  <!-->
  <p>gone</p>
*/}
<p>{a}</p>
`,
        count: 4,
    },
    {
        language: 'typescript',
        file: 'Inline.astro',
        text: `---
const a = 1;
---
{/* <!-- x --> */}
<p>{a}</p>
<p>b</p>
`,
        count: 5,
    },
    {
        language: 'typescript',
        file: 'App.VUE',
        text: `<template>
  <!-- A template comment. -->
  <p>Text.</p>
</template>
`,
        count: 3,
    },
    {
        language: 'typescript',
        file: 'Alternate.vue',
        text: `<!-- A note. --!>
<script>
// A script comment.
const value = 1;
</script>
<!-- A closing comment. -->
`,
        count: 3,
    },
    {
        language: 'typescript',
        file: 'Ended.vue',
        text: `<!-- old <!-->
<script>
const a = 1;
// c
</script>
<!-- x -->
`,
        count: 3,
    },
    {
        language: 'typescript',
        file: 'Empty.vue',
        text: `<template>
  <!-->
  <p>First.</p>
  <!--->
  <p>Second.</p>
  <!-- A template comment. -->
</template>
`,
        count: 4,
    },
] as const;
export const LONG_JAVASCRIPT_FILE = `export const values = [
1,
2,
3
];
`;
export const LONG_PYTHON_FILE = `VALUE_0 = 0
VALUE_1 = 1
VALUE_2 = 2
VALUE_3 = 3
VALUE_4 = 4
VALUE_5 = 5
VALUE_6 = 6
VALUE_7 = 7
VALUE_8 = 8
VALUE_9 = 9
VALUE_10 = 10
VALUE_11 = 11
VALUE_12 = 12`;

// shared prefixes
export const NESTJS_PREFIX_RESULTS: Array<{ scope: string; status: 'passed' | 'failed'; paths: string[] }> = [
    { scope: '', status: 'failed', paths: ['feature.controller.spec.ts'] },
    { scope: 'app', status: 'failed', paths: ['app/custom.one.ts', 'app/jsx.controller.tsx'] },
    { scope: 'app/deep', status: 'passed', paths: [] },
    { scope: 'sibling', status: 'failed', paths: ['sibling/feature.controller.spec.ts'] },
];
