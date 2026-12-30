import { test, expect } from 'bun:test';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { assertCheckSample } from '#tests/setup/cli/samples.ts';
import { createSandbox } from '#tests/setup/sandboxes/create.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

import {
    LOCAL_DESCRIBE_TS,
    FUNCTION_ORDER_TSX,
    TEST_FUNCTION_ORDER,
    FUNCTION_ORDER_CASES,
    FUNCTION_ORDER_SWIFT,
    UPPERCASE_PYTHON_FILE,
    FUNCTION_ORDER_PYTHON,
    FUNCTION_ORDER_TYPESCRIPT,
} from '#tests/config/configurations/general/structure/code.ts';

test.each([...FUNCTION_ORDER_CASES])('$name', async ({ path, line, message, source, corrected }) => {
    await using sandbox = await createSandbox({
        configurations: ['typescript'],
        files: { 'package.json': '{"private":true}\n' },
    });
    await assertCheckSample(sandbox, {
        check: 'structure/function-order',
        files: { [path]: source },
        expected: {
            file: path,
            rule: 'private-below-public',
            line,
            message: expect.stringContaining(message) as string,
        },
        corrected: { files: { [path]: corrected } },
    });
});

test('a helper above the first test passes, and so does one below a test call in a source file', async () => {
    await using sandbox = await createGitSandbox({
        'tests/rows.test.ts': TEST_FUNCTION_ORDER,
        'src/report.ts': LOCAL_DESCRIBE_TS,
        'gspot.toml': buildSandboxSettings(['typescript'], { level: 'all' }),
    });
    expect(await runSandboxCheck(sandbox.path, 'structure/function-order')).toStrictEqual([]);
});

test('a private Python function below a public one is reported, and one above it and a dunder function are not', async () => {
    await using sandbox = await createGitSandbox({
        'rows.py': FUNCTION_ORDER_PYTHON,
        'gspot.toml': buildSandboxSettings(['python'], { level: 'all' }),
    });
    const findings = await runSandboxCheck(sandbox.path, 'structure/function-order');
    expect(findings.map(({ line, rule, message }) => ({ line, rule, message }))).toStrictEqual([
        {
            line: 9,
            rule: 'private-below-public',
            message: expect.stringMatching(/\b_split_row\b.+\bload_rows\b/u) as string,
        },
        {
            line: 13,
            rule: 'private-below-public',
            message: expect.stringMatching(/\b_parse_row\b.+\bload_rows\b/u) as string,
        },
    ]);
});

test('a private Python function below a public one is reported in a file with an upper-case extension', async () => {
    await using sandbox = await createGitSandbox({
        ...UPPERCASE_PYTHON_FILE.files,
        'gspot.toml': buildSandboxSettings(['python'], { level: 'all' }),
    });
    const findings = await runSandboxCheck(sandbox.path, 'structure/function-order');
    expect(findings.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual([
        ...UPPERCASE_PYTHON_FILE.findings,
    ]);
});

test('a private or fileprivate Swift function below an internal one is reported, and methods are not', async () => {
    await using sandbox = await createGitSandbox({
        'Sources/Report.swift': FUNCTION_ORDER_SWIFT,
        'gspot.toml': buildSandboxSettings(['swift'], { level: 'all' }),
    });
    const findings = await runSandboxCheck(sandbox.path, 'structure/function-order');
    expect(findings.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual([
        { file: 'Sources/Report.swift', line: 9, rule: 'private-below-public' },
        { file: 'Sources/Report.swift', line: 13, rule: 'private-below-public' },
    ]);
});

test('a private JavaScript or TypeScript function or function constant below an exported one is reported', async () => {
    await using sandbox = await createGitSandbox({
        'src/rows.ts': FUNCTION_ORDER_TYPESCRIPT,
        'src/view.tsx': FUNCTION_ORDER_TSX,
        'src/tool.mjs': `export default () => run();
async function run() {}
`,
        'gspot.toml': buildSandboxSettings(['javascript', 'typescript'], { level: 'all' }),
    });
    const findings = await runSandboxCheck(sandbox.path, 'structure/function-order');
    expect(findings.map(({ file, line }) => `${file}:${String(line)}`)).toStrictEqual([
        'src/rows.ts:5',
        'src/rows.ts:7',
        'src/rows.ts:11',
        'src/tool.mjs:2',
        'src/view.tsx:4',
    ]);
    expect(findings[0]?.message).toMatch(/\blate\b.+\brun\b/u);
});
