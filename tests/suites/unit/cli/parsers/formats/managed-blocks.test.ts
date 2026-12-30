import { test, expect } from 'bun:test';
import type { GspotError } from '#cli/system/errors.ts';
import { runGitStep } from '#tests/setup/system/git.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { BLOCK_FORMATS, MALFORMED_BLOCKS } from '#tests/config/parsers/formats.ts';
import { replaceBlock, findBlockBody, findBlockSpan } from '#cli/parsers/formats/managed-blocks.ts';

test('a managed block is appended and replaced without changing your own text', () => {
    const first = replaceBlock(
        'AGENTS.md',
        `# Mine

text
`,
        'block one',
    );
    expect(findBlockBody('AGENTS.md', first)).toBe('block one');
    const second = replaceBlock('AGENTS.md', first, 'block two');
    expect(findBlockBody('AGENTS.md', second)).toBe('block two');
    expect(second).toStartWith(`# Mine

text

`);
    expect(replaceBlock('AGENTS.md', second, 'block two')).toBe(second);
});

test('a new block goes first in .gitattributes, so the rules of the repository keep winning', async () => {
    const text = replaceBlock('.gitattributes', '*.bat text eol=crlf\n', '* text=auto eol=lf');
    await using sandbox = await createGitSandbox({ '.gitattributes': text });
    expect(runGitStep(sandbox.path, ['check-attr', 'eol', 'run.bat'])).toBe('run.bat: eol: crlf');
    expect(runGitStep(sandbox.path, ['check-attr', 'eol', 'run.sh'])).toBe('run.sh: eol: lf');
});

test.each([...MALFORMED_BLOCKS])('findBlockSpan refuses malformed markers in $path: $source', (context) => {
    const { source, path } = context;
    const refusal = matchFields<GspotError>({
        name: 'GspotError',
        code: 'filesystem',
        message: expect.stringContaining(path) as string,
    });
    expect(() => findBlockSpan(context.path, source)).toThrow(refusal);
});

test.each([...BLOCK_FORMATS])('block readers keep your own text in $path', (context) => {
    expect(findBlockSpan(context.path, 'authored text')).toBeUndefined();
    const source = `before\n${context.start}\n  instructions  \n${context.end}\nafter`;
    expect(findBlockBody(context.path, source)).toBe('instructions');
    const replaced = replaceBlock(context.path, source, 'replacement');
    expect(replaced).toStartWith('before\n');
    expect(replaced).toEndWith('after');
    expect(findBlockBody(context.path, replaced)).toBe('replacement');
});
