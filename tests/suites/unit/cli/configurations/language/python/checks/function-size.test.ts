import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { PYTHON_FUNCTION_BODIES, NESTED_DOCSTRING_FUNCTION } from '#tests/config/configurations/language/python.ts';

test('Python function size excludes a multiline docstring and keeps comment-like string lines', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['python'], {
            level: 'all',
            tables: '[limits.python]\nmax_function_lines = 3\n',
        }),
        'main.py': PYTHON_FUNCTION_BODIES,
    });
    expect(await runSandboxCheck(sandbox.path, 'python/function-size')).toMatchObject([
        {
            file: 'main.py',
            line: 8,
            rule: 'function-lines',
            message: expect.stringMatching(/\blong\b.+\b5\b.+\b3\b/u) as string,
        },
    ]);
});

test.each(['LF', 'CRLF'])('Python counts five lines outside nested docstrings with %s endings', async (ending) => {
    const source = ending === 'LF' ? NESTED_DOCSTRING_FUNCTION : NESTED_DOCSTRING_FUNCTION.replaceAll('\n', '\r\n');
    const atLimit = buildSandboxSettings(['python'], {
        level: 'all',
        tables: '[limits.python]\nmax_function_lines = 5\n',
    });
    await using sandbox = await createGitSandbox({ 'gspot.toml': atLimit, 'main.py': source });
    expect(await runSandboxCheck(sandbox.path, 'python/function-size')).toStrictEqual([]);
    const over = buildSandboxSettings(['python'], {
        level: 'all',
        tables: '[limits.python]\nmax_function_lines = 4\n',
    });
    await writeFile(join(sandbox.path, 'gspot.toml'), over);
    expect(await runSandboxCheck(sandbox.path, 'python/function-size')).toMatchObject([
        {
            file: 'main.py',
            line: 1,
            rule: 'function-lines',
            message: expect.stringMatching(/\bouter\b.+\b5\b.+\b4\b/u) as string,
        },
    ]);
});
