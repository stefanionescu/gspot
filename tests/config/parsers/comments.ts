// code comments
export const COMMENT_BOUNDARIES = [
    [
        'Bats quoted hash',
        'test/run.bats',
        'echo "# marker: Literal sample text." # marker: Required interface.\n',
        1,
        ['shell', 'bash', 'bats', 'text'],
    ],
    ['Python type stub', 'stub.pyi', 'x: int  # marker: Required interface.\n', 1, ['python', 'pyi', 'text']],
    [
        'extensionless Bash script',
        '.mise/tasks/test',
        '#!/usr/bin/env bash\necho "# marker: Literal sample text." # marker: Required interface.\n',
        2,
        ['shell', 'executable', 'text'],
    ],
    [
        'extensionless Python script',
        'scripts/check',
        '#!/usr/bin/env python3\nx = "# marker: Literal sample text."  # marker: Required interface.\n',
        2,
        ['python', 'executable', 'text'],
    ],
    [
        'TypeScript declaration',
        'source.d.ts',
        'declare const text: "// marker: Literal sample text."; // marker: Required interface.\n',
        1,
        ['typescript', 'text'],
    ],
    [
        'TOML multiline basic string',
        'source.toml',
        `value = """
# marker: Literal sample text.
"""
# marker: Required interface.
actual = 1
`,
        4,
        [],
    ],
    [
        'SQL dollar-quoted value',
        'source.sql',
        `select $body$
-- marker: Literal sample text.
$body$;
-- marker: Required interface.
select 1;
`,
        4,
        [],
    ],
    [
        'SQL multiline quoted value',
        'source.sql',
        `select '
-- marker: Literal sample text.
';
-- marker: Required interface.
select 1;
`,
        4,
        [],
    ],
    [
        'Postgres block comment',
        'source.pgsql',
        `/* Example directive:
-- marker: Literal sample text.
*/
-- marker: Required interface.
select 1;
`,
        4,
        [],
    ],
    [
        'psql echo argument',
        'source.psql',
        String.raw`\echo -- marker: Literal sample text.
-- marker: Required interface.
select 1;
`,
        2,
        [],
    ],
    [
        'Markdown fenced HTML',
        'source.md',
        `\`\`\`html
<!-- marker: Literal sample text. -->
\`\`\`
<!-- marker: Required interface. -->
Text.
`,
        4,
        [],
    ],
    [
        'MDX expression that holds a comment and code',
        'page.mdx',
        `<p>{/* marker: Literal sample text. */ count}</p>

{/* marker: Required interface. */}
`,
        3,
        [],
    ],
    [
        'Markdown line after an emoji',
        'source.md',
        `Example 😀

<!-- marker: Required interface. -->
Text.
`,
        3,
        [],
    ],
    [
        'YAML literal block',
        'source.yaml',
        `value: |
  # marker: Literal sample text.
# marker: Required interface.
actual: 1
`,
        3,
        [],
    ],
    [
        'HTML script content',
        'source.html',
        `<script>
const value = "<!-- marker: Literal sample text. -->";
</script>
<!-- marker: Required interface. -->
<div></div>
`,
        4,
        [],
    ],
    [
        'HTML empty comment',
        'source.html',
        `<!-->
<p>Text.</p>
<!-- marker: Required interface. -->
`,
        3,
        [],
    ],
    [
        'HTML empty comment with a dash',
        'source.html',
        `<!--->
<p>Text.</p>
<!-- marker: Required interface. -->
`,
        3,
        [],
    ],
    [
        'Vue empty comment with a dash',
        'source.vue',
        `<template>
  <!--->
  <p>Text.</p>
  <!-- marker: Required interface. -->
</template>
`,
        4,
        [],
    ],
    [
        'HTML attribute value',
        'source.html',
        `<p data-note="<!-- marker: Literal sample text. -->">Text.</p>
<!-- marker: Required interface. -->
`,
        2,
        [],
    ],
    [
        'CSS string',
        'source.css',
        `p::before { content: '/* marker: Literal'; }
p { color: red; }
p::after { content: 'sample text. */'; }
/* marker: Required interface. */
`,
        4,
        [],
    ],
] as const;
const EMPTY_COMMENT_COMPONENT = `<!-->
<script>
// marker: Script directive.
</script>
<style>
/* marker: Style directive. */
</style>
<!-- marker: Markup directive. -->
`;
export const COMPONENT_COMMENTS = [
    {
        path: 'Component.vue',
        source: `<script lang="tsx">const view = <p>// marker: JSX text.</p>;
// marker: Script directive.
</script>
<p>{/* marker: Template text. */}</p>
<style lang="scss">
$accent: red;
// marker: Style line directive. /* marker: Line comment text. */
p { color: $accent; } /* marker: Style block directive. */
</style>
`,
        lines: [2, 7, 8],
    },
    {
        path: 'Component.svelte',
        source: `<script context="module">
// marker: Module directive.
</script>
<script>
// marker: Instance directive.
</script>
<p>// marker: Template text.</p>
<!-- marker: Markup directive. -->
`,
        lines: [2, 5, 8],
    },
    {
        path: 'Page.astro',
        source: `---
// marker: Front matter directive.
const sample = "<!-- marker: String text. -->";
---
<p>// marker: Template text.</p>
<p>{/* marker: Expression directive. */}</p>
<script>
// marker: Script directive.
</script>
<style>
.empty {/* marker: Style directive. */}
</style>
<!-- marker: Markup directive. -->
`,
        lines: [2, 6, 8, 11, 13],
    },
    { path: 'Empty.vue', source: EMPTY_COMMENT_COMPONENT, lines: [3, 6, 8] },
    { path: 'Empty.svelte', source: EMPTY_COMMENT_COMPONENT, lines: [3, 6, 8] },
    { path: 'Empty.astro', source: EMPTY_COMMENT_COMPONENT, lines: [3, 6, 8] },
] as const;
export const MDX_EXPORT_COMMENT = `export const items = [
  {/* placeholder */},
]`;
export const OVERLAPPING_COMMENTS = [
    {
        label: 'an HTML comment inside an Astro expression comment',
        path: 'Page.astro',
        source: `{/*
  <!-- old markup -->
*/}
<p>{/* <!-- x --> */}</p>
`,
        lines: [1, 4],
    },
    {
        label: 'an HTML comment inside an MDX expression comment',
        path: 'page.mdx',
        source: '{/* <!-- x --> */}\n',
        lines: [1],
    },
] as const;
export const QUOTED_EMPTY_COMMENTS = '<p title="<!-->">a</p>\n<script>const s = "<!-->";</script>\n';

// python docstrings
export const DOCSTRING_CASES = [
    ['', 'todo'],
    ['r', 'todo'],
    ['f', undefined],
    ['rb', undefined],
] as const;

// sql comments
export const NESTED_COMMENT_SQL = [
    '-- 前言',
    '/* outer',
    ' /* nested */',
    '*/',
    'DROP TABLE app.users;',
    '-- Between statements.',
    '/* next */',
    ' SELECT 1;',
].join('\n');
export const QUOTED_PSQL_SOURCES = [
    String.raw`SELECT ':value', E'\\:value', $$:value$$, $body$
\set literal
$body$;`,
    '/* :value /* :nested */ :value */',
    '-- :value',
    'SELECT 1::int;',
] as const;
