import { test, expect } from 'bun:test';
import { stringify } from '@decimalturn/toml-patch';
import { openSession } from '#cli/engine/session.ts';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildGeneratedFiles } from '#cli/generation/generate.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { getManifestTarget, readGeneratedFile } from '#tests/setup/cli/generated-files.ts';
import { BROKEN_MDX_FENCE, MARKDOWN_FENCE_CASES } from '#tests/config/configurations/language/markdown.ts';

test.each([...MARKDOWN_FENCE_CASES])(
    'markdown/fences reports each fence that does not parse: $name',
    async ({ markdown, lines }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['markdown'], { level: 'all' }),
            'example.md': markdown,
        });
        const found = await runSandboxCheck(sandbox.path, 'markdown/fences', { paths: ['example.md'] });
        expect(found.map(({ line, rule }) => [line, rule])).toStrictEqual(lines.map((line) => [line, 'syntax']));
    },
);

test('a broken fence in MDX reports its source line', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['markdown']),
        ...BROKEN_MDX_FENCE.files,
    });
    const findings = await runSandboxCheck(sandbox.path, 'markdown/fences');
    expect(findings).toMatchObject([...BROKEN_MDX_FENCE.findings]);
});

test('options for a rule that the formatter owns are refused', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['markdown'], {
            tables: stringify({ tools: { markdownlint: { rules: { MD009: { br_spaces: 2 } } } } }),
        }),
    });
    using session = await openSession(sandbox.path);
    expect(() => buildGeneratedFiles(session)).toThrow(expect.objectContaining({ code: 'settings' }));
});

test('MkDocs disables the code block and unused reference rules only when selected', async () => {
    const target = getManifestTarget('markdown', 'markdownlint.jsonc');
    const selected = JSON.parse(
        await readGeneratedFile(buildSandboxSettings(['markdown', 'mkdocs']), target, {}),
    ) as Record<string, unknown>;
    const alone = JSON.parse(await readGeneratedFile(buildSandboxSettings(['markdown']), target, {})) as Record<
        string,
        unknown
    >;
    expect(selected).toMatchObject({ MD046: false, MD053: false });
    expect(alone['MD046']).toMatchObject({ style: 'fenced' });
    expect(alone['MD053']).not.toBe(false);
});
