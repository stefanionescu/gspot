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
// Each sample holds blank lines, comment-only lines, and comment markers inside strings, which count as code.
export const CODE_LINE_CASES = [
    {
        language: 'python',
        file: 'source.py',
        text: `"""A module docstring counts as code."""

# A comment line.
VALUE = """first
# not a comment
last"""


def read():
    """A function docstring counts as code."""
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
export const NESTJS_PREFIX_RESULTS: Array<{ scope: string; paths: string[] }> = [
    { scope: '', paths: ['feature.controller.spec.ts'] },
    { scope: 'app', paths: ['app/custom.one.ts', 'app/jsx.controller.tsx'] },
    { scope: 'app/deep', paths: [] },
    { scope: 'sibling', paths: ['sibling/feature.controller.spec.ts'] },
];
