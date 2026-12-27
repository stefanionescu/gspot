import { test, expect } from 'bun:test';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

import {
    CALLER_CASES,
    TRIVIAL_FILES,
    BASH_MAIN_CASES,
    ACCESSOR_FINDINGS,
    PYTHON_INTERFACES,
    PYTHON_ENTRY_POINTS,
    SAME_NAME_FORWARDER,
    ACCESSOR_DECLARATIONS,
    STATEMENT_COUNT_CASES,
    SHARED_PYTHON_DECISION,
    TRIVIAL_FUNCTION_CASES,
    NESTED_PYTHON_FUNCTIONS,
} from '#tests/config/configurations/general/structure/trivial-functions.ts';

test('Swift keeps initializers, reports accessors, decorated methods, and nested functions, and counts the statements of closures toward their function', async () => {
    await using initialSandbox = await createGitSandbox({
        ['example.swift']: ACCESSOR_DECLARATIONS,
        'gspot.toml': buildSandboxSettings(['swift'], {
            level: 'all',
            tables: `[limits.swift]\ntrivial_function_statements = ${String(2)}\n`,
        }),
    });
    const initial = await runSandboxCheck(initialSandbox.path, 'structure/trivial-functions');
    expect(initial.map(({ rule, line, message }) => ({ rule, line, message }))).toStrictEqual(
        ACCESSOR_FINDINGS.map((finding) => ({ rule: 'trivial-function', ...finding })),
    );
    await using increasedSandbox = await createGitSandbox({
        ['example.swift']: ACCESSOR_DECLARATIONS,
        'gspot.toml': buildSandboxSettings(['swift'], {
            level: 'all',
            tables: `[limits.swift]\ntrivial_function_statements = ${String(3)}\n`,
        }),
    });
    const increased = await runSandboxCheck(increasedSandbox.path, 'structure/trivial-functions');
    expect(increased.map(({ rule, line }) => ({ rule, line }))).toStrictEqual(
        [4, 5, 7, 9].map((line) => ({ rule: 'trivial-function', line })),
    );
});

test.each([...TRIVIAL_FUNCTION_CASES])(
    'Swift $name reports the trivial functions at lines $lines',
    async ({ source, lines }) => {
        await using sandbox = await createGitSandbox({
            ['Source.swift']: source,
            'gspot.toml': buildSandboxSettings(['swift'], {
                level: 'all',
                tables: `[limits.swift]\ntrivial_function_statements = ${String(2)}\n`,
            }),
        });
        const result = await runSandboxCheck(sandbox.path, 'structure/trivial-functions');
        expect(result.map((finding) => ({ line: finding.line, rule: finding.rule }))).toStrictEqual(
            lines.map((line) => ({ line, rule: 'trivial-function' })),
        );
    },
);

test('Python counts the statements of nested functions, lambdas, and control flow, reports a decorated method, and skips lambdas in a dict', async () => {
    await using initialSandbox = await createGitSandbox({
        ['example.py']: NESTED_PYTHON_FUNCTIONS,
        'gspot.toml': buildSandboxSettings(['python'], {
            level: 'all',
            tables: `[limits.python]\ntrivial_function_statements = ${String(2)}\n`,
        }),
    });
    const initial = await runSandboxCheck(initialSandbox.path, 'structure/trivial-functions');
    expect(initial.map(({ rule, line }) => ({ rule, line }))).toStrictEqual([{ rule: 'trivial-function', line: 3 }]);
    await using increasedSandbox = await createGitSandbox({
        ['example.py']: NESTED_PYTHON_FUNCTIONS,
        'gspot.toml': buildSandboxSettings(['python'], {
            level: 'all',
            tables: `[limits.python]\ntrivial_function_statements = ${String(3)}\n`,
        }),
    });
    const increased = await runSandboxCheck(increasedSandbox.path, 'structure/trivial-functions');
    expect(increased.map(({ rule, line }) => ({ rule, line }))).toStrictEqual(
        [3, 6, 11].map((line) => ({ rule: 'trivial-function', line })),
    );
});

test('Python keeps protocol, overload, abstract and property declarations but checks ordinary methods', async () => {
    await using sandbox = await createGitSandbox({
        ['interfaces.py']: PYTHON_INTERFACES,
        'gspot.toml': buildSandboxSettings(['python'], {
            level: 'all',
            tables: `[limits.python]\ntrivial_function_statements = ${String(2)}\n`,
        }),
    });
    const findings = await runSandboxCheck(sandbox.path, 'structure/trivial-functions');
    expect(findings.map(({ rule, line }) => ({ rule, line }))).toStrictEqual(
        [19].map((line) => ({ rule: 'trivial-function', line })),
    );
});

test('a Python test stays and a re-export __init__.py reports only without index-only', async () => {
    const settings = buildSandboxSettings(['python'], { level: 'all' });
    const files = {
        'tests/test_cart.py': 'def test_total():\n    assert total() == 1\n',
        'shop/__init__.py': 'from .cart import Cart\n',
    };
    await using reported = await createGitSandbox({ ...files, 'gspot.toml': settings });
    const findings = await runSandboxCheck(reported.path, 'structure/trivial-functions');
    expect(findings.map(({ file, rule }) => ({ file, rule }))).toStrictEqual([
        { file: 'shop/__init__.py', rule: 'trivial-file' },
    ]);
    await using kept = await createGitSandbox({
        ...files,
        'gspot.toml': `${settings}[structure]\nreexports = { value = "index-only", reason = "The library publishes its API here." }\n`,
    });
    const keptFindings = await runSandboxCheck(kept.path, 'structure/trivial-functions');
    expect(keptFindings).toStrictEqual([]);
});

test.each([...STATEMENT_COUNT_CASES])(
    '%s reports a function of two statements, not counting comments and docstrings',
    async (language, source) => {
        const extension = ({ python: 'py', bash: 'sh', swift: 'swift' } as const)[language];
        await using sandbox = await createGitSandbox({
            [`example.${extension}`]: source,
            'gspot.toml': buildSandboxSettings([language], {
                level: 'all',
                tables: `[limits.${language}]\ntrivial_function_statements = ${String(2)}\n`,
            }),
        });
        const findings = await runSandboxCheck(sandbox.path, 'structure/trivial-functions');
        expect(findings.map(({ line, rule }) => ({ line, rule }))).toStrictEqual([
            {
                line: 1,
                rule: 'trivial-function',
            },
        ]);
    },
);

test.each([...BASH_MAIN_CASES])('Bash with %s reports the function on line 1 alone', async (_name, source) => {
    await using sandbox = await createGitSandbox({
        'run.sh': source,
        'gspot.toml': buildSandboxSettings(['bash'], {
            level: 'all',
            tables: `[limits.bash]\ntrivial_function_statements = ${String(2)}\n`,
        }),
    });
    const findings = await runSandboxCheck(sandbox.path, 'structure/trivial-functions');
    expect(findings.map(({ line, rule }) => ({ line, rule }))).toStrictEqual([{ line: 1, rule: 'trivial-function' }]);
});

test.each([...CALLER_CASES])(
    '$language reports a trivial function that two places call',
    async ({ language, definition, source, callers, message }) => {
        await using sandbox = await createGitSandbox({
            [definition]: source,
            ...callers,
            'gspot.toml': buildSandboxSettings([language], { level: 'all' }),
        });
        const findings = await runSandboxCheck(sandbox.path, 'structure/trivial-functions');
        expect(
            findings.map((finding) => ({ file: finding.file, line: finding.line, message: finding.message })),
        ).toStrictEqual([{ file: definition, line: 1, message }]);
    },
);

test.each([...TRIVIAL_FILES])('$name gets the findings $expected', async ({ language, file, source, expected }) => {
    await using sandbox = await createGitSandbox({
        [file]: source,
        'gspot.toml': buildSandboxSettings([language], {
            level: 'all',
            tables: `[limits.${language}]\ntrivial_function_statements = ${String(2)}\n`,
        }),
    });
    const findings = await runSandboxCheck(sandbox.path, 'structure/trivial-functions');
    expect(findings.map(({ rule }) => rule)).toStrictEqual([...expected]);
});

test.each([
    { file: 'tests/test_store.py', lines: [8, 14] },
    { file: 'src/store.py', lines: [8, 11, 13, 14] },
])('Python keeps only the test and class entry points in $file', async ({ file, lines }) => {
    await using sandbox = await createGitSandbox({
        [file]: PYTHON_ENTRY_POINTS,
        'gspot.toml': buildSandboxSettings(['python'], { level: 'all' }),
    });
    const findings = await runSandboxCheck(sandbox.path, 'structure/trivial-functions');
    expect(findings.map(({ line, rule }) => ({ line, rule }))).toStrictEqual(
        lines.map((line) => ({ line, rule: 'trivial-function' })),
    );
});

test('a shared Python decision stays while a single-use forwarder reports', async () => {
    await using sandbox = await createGitSandbox({
        'policy.py': SHARED_PYTHON_DECISION,
        'gspot.toml': buildSandboxSettings(['python'], { level: 'all' }),
    });
    const findings = await runSandboxCheck(sandbox.path, 'structure/trivial-functions');
    expect(findings.map(({ line, rule }) => ({ line, rule }))).toStrictEqual([{ line: 4, rule: 'trivial-function' }]);
});

test('calls to a shared decision do not excuse a same-name forwarding method', async () => {
    await using sandbox = await createGitSandbox({
        'policy.py': SAME_NAME_FORWARDER,
        'gspot.toml': buildSandboxSettings(['python'], { level: 'all' }),
    });
    const findings = await runSandboxCheck(sandbox.path, 'structure/trivial-functions');
    expect(findings.map(({ line, rule }) => ({ line, rule }))).toStrictEqual([{ line: 5, rule: 'trivial-function' }]);
});
