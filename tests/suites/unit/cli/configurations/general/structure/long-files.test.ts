import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

import {
    CODE_LINE_CASES,
    LONG_PYTHON_FILE,
    LONG_JAVASCRIPT_FILE,
} from '#tests/config/configurations/general/structure/files.ts';

test.each(['.sh', ''])('Bash %s heredocs and multiline strings count as code lines', async (extension) => {
    const source = '#!/bin/sh\n# comment\ncat <<\'EOF\'\n# literal\nEOF\nvalue="first\n# literal\nlast"\n';
    const file = `run${extension}`;
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash'], { level: 'all', tables: '[limits.bash]\nmax_file_lines = 5\n' }),
        [file]: source,
    });
    const found = await runSandboxCheck(sandbox.path, 'structure/long-files');
    expect(found).toStrictEqual([
        expect.objectContaining({
            file,
            line: 1,
            rule: 'file-lines',
            message: expect.stringMatching(/\b6\b.+\b5\b/u) as string,
        }),
    ]);
});

test('long files checks authored covered languages and leaves generated, vendored, and ESLint-owned files out', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['python', 'javascript'], {
            level: 'all',
            tables: '[limits]\nmax_file_lines = 2\n',
        }),
        'source.py': LONG_PYTHON_FILE,
        '.gspot/generated.py': LONG_PYTHON_FILE,
        'vendor/copied.py': LONG_PYTHON_FILE,
        'source.js': LONG_JAVASCRIPT_FILE,
    });
    const findings = await runSandboxCheck(sandbox.path, 'structure/long-files');
    expect(findings.map(({ file, rule, message }) => ({ file, rule, message }))).toStrictEqual([
        { file: 'source.py', rule: 'file-lines', message: expect.stringMatching(/\b13\b.+\b2\b/u) as string },
    ]);
});

test.each([
    ...CODE_LINE_CASES.map((sample) => ({ ...sample, lineEnd: 'LF' })),
    ...CODE_LINE_CASES.map((sample) => ({ ...sample, lineEnd: 'CRLF', text: sample.text.replaceAll('\n', '\r\n') })),
])(
    '$file with $lineEnd line ends has $count code lines, without its blank and comment-only lines',
    async ({ language, file, text, count }) => {
        const prefix = `[limits.${language}]\nmax_file_lines = `;
        const over = buildSandboxSettings([language], { level: 'all', tables: prefix + String(count - 1) });
        await using sandbox = await createGitSandbox({ 'gspot.toml': over, [file]: text });
        const message = `This file has ${String(count)} code lines, over the limit of ${String(count - 1)} in limits.${language}.max_file_lines.`;
        expect(await runSandboxCheck(sandbox.path, 'structure/long-files')).toMatchObject([
            { file, rule: 'file-lines', message },
        ]);
        const atLimit = buildSandboxSettings([language], { level: 'all', tables: prefix + String(count) });
        await writeFile(join(sandbox.path, 'gspot.toml'), atLimit);
        expect(await runSandboxCheck(sandbox.path, 'structure/long-files')).toStrictEqual([]);
    },
);
