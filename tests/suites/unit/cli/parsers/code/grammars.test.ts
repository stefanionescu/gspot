import { join } from 'node:path';
import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { overrideEnvironment } from '#tests/setup/system/environment.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { parseSource, detectGrammar } from '#cli/parsers/code/grammars.ts';

test('parsed source copies remain usable after the session releases its resources', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    const source = 'const counter: number = 1;';
    using copies = new DisposableStack();
    using session = await openSession(sandbox.path);
    const typescript = copies.use(await parseSource('typescript', source, session));
    const javascript = copies.use(await parseSource('javascript', source, session));
    expect(typescript.rootNode.hasError).toBe(false);
    expect(javascript.rootNode.hasError).toBe(true);
    session[Symbol.dispose]();
    expect(typescript.rootNode.text).toBe(source);
});

test('a long parse pass lets the event loop run', async () => {
    using _loaded = await parseSource('bash', 'echo ready\n');
    let hasLoopRun = false;
    setImmediate(() => {
        hasLoopRun = true;
    });
    for (let parsed = 0; parsed < 200; parsed += 1) {
        using _tree = await parseSource('bash', 'echo ready\n');
    }
    expect(hasLoopRun).toBe(true);
});

test('a damaged grammar names its file and the command that restores it', async () => {
    await using cache = await testdir({ 'gspot/grammars/python.wasm': 'damaged' });
    using _environment = overrideEnvironment({ XDG_CACHE_HOME: cache.path });
    const error = await captureRejection(parseSource('python', 'value = 1\n'));
    expect(error).toMatchObject({ name: 'GspotError', code: 'tool' });
    expect(error.message).toContain(join(cache.path, 'gspot/grammars/python.wasm'));
    expect(error.message).toContain('gspot install');
});

test.each([
    ['runtime:bun', 'typescript'],
    ['runtime:deno', 'typescript'],
    ['runtime:node', 'javascript'],
] as const)('a Node script without an extension tagged %s reads with the %s grammar', (runtime, grammar) => {
    const tags = ['javascript', 'node', 'executable', 'text', 'shebang:node', runtime];
    expect(detectGrammar({ path: 'scripts/build', tags })).toBe(grammar);
});
