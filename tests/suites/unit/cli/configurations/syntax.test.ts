import { test, expect } from 'bun:test';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { selectGrammar } from '#cli/configurations/syntax.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { BROKEN_JSON_SAMPLE, BROKEN_TOML_SAMPLE } from '#tests/config/configurations/shared.ts';

test('a JSON file broken at line 12 reports syntax at that line and column', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['xcode']),
        ...BROKEN_JSON_SAMPLE.files,
    });
    const findings = await runSandboxCheck(sandbox.path, 'xcode/assets');
    expect(findings.map(({ file, line, column, rule }) => ({ file, line, column, rule }))).toStrictEqual([
        BROKEN_JSON_SAMPLE.finding,
    ]);
});

test('a mise.toml broken at line 40 reports syntax at that line and column', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript']),
        'package.json': '{"packageManager":"bun@1.0.0"}',
        ...BROKEN_TOML_SAMPLE.files,
    });
    const findings = await runSandboxCheck(sandbox.path, 'dependencies/package-manager-pin');
    expect(findings.map(({ file, line, column, rule }) => ({ file, line, column, rule }))).toStrictEqual([
        BROKEN_TOML_SAMPLE.finding,
    ]);
});

test('javascript reads a Bun script with the TypeScript grammar, and leaves a .ts file to typescript', () => {
    const tags = ['javascript', 'node', 'executable', 'text', 'shebang:node', 'runtime:bun'];
    expect(selectGrammar({ path: 'scripts/build', tags }, 'javascript')).toBe('typescript');
    expect(selectGrammar({ path: 'src/build.ts', tags: ['typescript', 'text'] }, 'javascript')).toBeUndefined();
});
