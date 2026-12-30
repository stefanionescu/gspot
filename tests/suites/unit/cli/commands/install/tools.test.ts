import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { test, spyOn, expect } from 'bun:test';
import { GspotError } from '#cli/system/errors.ts';
import { openSession } from '#cli/engine/session.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { readFile, writeFile } from 'node:fs/promises';
import { runGspot } from '#tests/setup/cli/commands.ts';
import { readTree } from '#tests/setup/system/files.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { installOutputSchema } from '#tests/schemas/setup.ts';
import * as installers from '#cli/tools/installers/install.ts';
import { SWIFT_UI_FILES } from '#tests/config/setup/languages.ts';
import { GSPOT_FOLDER, MISSING_CODE } from '#cli/config/system.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { SHARED_GRAMMARS } from '#tests/setup/runner/run-folder.ts';
import { TOOLS_MISSING_MESSAGE } from '#cli/config/commands/setup.ts';
import { EMPTY_TOOL_INSTALL } from '#tests/config/setup/sandboxes.ts';
import { testdir, createFileTree, type TestdirResult } from 'testdirs';
import { getManifestTarget } from '#tests/setup/cli/generated-files.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { serveGrammar, buildToolLockfiles } from '#tests/setup/cli/tools.ts';
import { fakeCommands, fakeExecutableLookup } from '#tests/setup/system/fakes.ts';

async function createMarkdownSandbox(): Promise<TestdirResult> {
    const sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['markdown']),
        'README.md': '# Example\n',
    });
    using session = await openSession(sandbox.path);
    await writeEveryGeneratedFile(session, openFileSystem(sandbox.path));
    return sandbox;
}

test('writing the generated files starts no npm, and install reports the missing npm', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash']),
        'entry.sh': 'echo example\n',
    });

    using npm = fakeCommands('npm', () =>
        Promise.resolve({ code: MISSING_CODE, stdout: '', stderr: '', end: 'missing', duration: 1 }),
    );
    using session = await openSession(sandbox.path);
    await writeEveryGeneratedFile(session, openFileSystem(sandbox.path));
    expect(npm).not.toHaveBeenCalled();
    const before = await readTree(sandbox.path);
    const structured = await runGspot(sandbox.path, ['install', '--json']);
    expect(structured.code, structured.stdout + structured.stderr).toBe(2);
    expect(JSON.parse(structured.stdout)).toMatchObject({
        error: 'install',
        message:
            'Cannot determine the npm version for the tool project: gspot cannot start npm from a PATH folder outside the repository. Install npm there, or pin an exact npm version in the packageManager field of package.json for gspot to start through mise, then run the command again.',
    });
    expect(await readTree(sandbox.path)).toStrictEqual(before);
});

test('an unexpected error during install prints the internal error once, its stack with --verbose, and changes nothing', async () => {
    await using sandbox = await createMarkdownSandbox();
    const before = await readTree(sandbox.path);
    using _commands = fakeCommands(undefined, (command) =>
        command[0] === 'npm'
            ? Promise.reject(new Error('Unexpected process failure.'))
            : Promise.resolve({ code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 }),
    );
    const failed = await runGspot(sandbox.path, ['install', '--json']);
    expect(failed.code).toBe(2);
    expect(JSON.parse(failed.stdout)).toMatchObject({ error: 'unexpected' });
    expect(failed.stdout).not.toContain('Unexpected process failure.');
    expect(await readTree(sandbox.path)).toStrictEqual(before);
    const verbose = await runGspot(sandbox.path, ['install', '--verbose', '--json']);
    expect(verbose.code).toBe(2);
    const { error, stack } = JSON.parse(verbose.stdout) as { error: string; stack: string };
    expect(error).toBe('unexpected');
    expect(stack).toContain('Unexpected process failure.');
});

test('install writes the tool projects again when an edit changed one', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash']),
        'entry.sh': 'echo example\n',
    });
    using session = await openSession(sandbox.path);
    await writeEveryGeneratedFile(session, openFileSystem(sandbox.path));
    const project = join(sandbox.path, GSPOT_PATHS.miseProject);
    const generated = await readFile(project, 'utf8');
    await writeFile(project, '[tools]\n');
    using _commands = fakeCommands(undefined, (command) => {
        if (command[1] === 'lock') throw new GspotError('install', 'The test stops at the first tool.');
        return Promise.resolve({ code: 0, stdout: '11.19.0\n', stderr: '', end: 'exited', duration: 1 });
    });
    await runGspot(sandbox.path, ['install', '--json']);
    expect(await readFile(project, 'utf8')).toBe(generated);
});

test('install writes the generated files, exits 1, and names the tools that stay missing', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash']),
        'entry.sh': 'echo example\n',
        'package.json': '{"private":true,"packageManager":"bun@1.4.2"}',
    });
    using session = await openSession(sandbox.path);
    await createFileTree(sandbox.path, buildToolLockfiles(session.toolConfigurations));
    using _lookup = fakeExecutableLookup((name) => (name === 'node' ? undefined : null));
    using _commands = fakeCommands(undefined, () =>
        Promise.resolve({ code: 0, stdout: '1.4.2\n', stderr: '', end: 'exited', duration: 1 }),
    );
    const result = await runGspot(sandbox.path, ['install', '--json']);
    expect(result.code, result.stdout + result.stderr).toBe(1);
    const report = installOutputSchema.parse(JSON.parse(result.stdout));
    expect(report.missing[0]).toContain('shfmt');
    const shellcheck = getManifestTarget('bash', 'shellcheckrc');
    expect(report.written).toContain(shellcheck);
    expect(existsSync(join(sandbox.path, shellcheck))).toBe(true);
});

test('install looks for mise once while installing Bun tools and reporting missing Python tools', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['python']),
        'package.json': '{"private":true,"packageManager":"bun@1.4.2"}',
    });
    using session = await openSession(sandbox.path);
    await createFileTree(sandbox.path, buildToolLockfiles(session.toolConfigurations));
    using lookup = fakeExecutableLookup((name) => (name === 'node' ? undefined : null));
    using commands = fakeCommands(undefined, () =>
        Promise.resolve({ code: 0, stdout: '1.4.2\n', stderr: '', end: 'exited', duration: 1 }),
    );
    const result = await runGspot(sandbox.path, ['install', '--json']);
    expect(result.code, result.stdout + result.stderr).toBe(1);
    const report = installOutputSchema.parse(JSON.parse(result.stdout));
    expect(report.missing.join(' ')).toContain('uv');
    expect(commands.mock.calls.some(([command]) => command.includes('bun') && command.includes('install'))).toBe(true);
    expect(lookup.mock.calls.filter(([name]) => name === 'mise')).toHaveLength(1);
});

test('install stopped by SIGINT reports cancellation once and exits 130', async () => {
    await using sandbox = await createMarkdownSandbox();
    const before = await readTree(sandbox.path);
    const cancellations: boolean[] = [];
    using _commands = fakeCommands(undefined, (_command, options) => {
        process.emit('SIGINT');
        cancellations.push(options.cancelSignal?.aborted === true);
        return Promise.reject(new Error('Installation canceled.'));
    });
    const result = await runGspot(sandbox.path, ['install', '--json']);
    expect(cancellations).toStrictEqual([true]);
    expect(result.code).toBe(130);
    expect(JSON.parse(result.stdout)).toMatchObject({ error: 'canceled' });
    expect(await readTree(sandbox.path)).toStrictEqual(before);
});

test('an install that leaves a tool missing says so in its summary', async () => {
    await using sandbox = await createMarkdownSandbox();
    using _install = spyOn(installers, 'installTools').mockResolvedValue({
        installed: ['taplo'],
        missing: ['shfmt'],
        notes: [],
        steps: [],
    });
    const result = await runGspot(sandbox.path, ['install', '--json']);
    expect(result.code, result.stdout + result.stderr).toBe(1);
    expect(JSON.parse(result.stdout)).toMatchObject({ summary: TOOLS_MISSING_MESSAGE });
});

test('install prints a note of the tool install under the note label', async () => {
    await using sandbox = await createMarkdownSandbox();
    using _install = spyOn(installers, 'installTools').mockResolvedValue({
        ...EMPTY_TOOL_INSTALL,
        notes: ['hooks already run from .husky/pre-commit'],
    });
    const result = await runGspot(sandbox.path, ['install']);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    expect(result.stdout).toContain('\nnote     hooks already run from .husky/pre-commit\n');
});

test('a refused pinned package manager keeps project files and gives no install loop', async () => {
    const files = { 'package.json': '{"packageManager":"bun@0.0.0"}\n' };
    await using sandbox = await createGitSandbox({
        ...files,
        source: 'kept\n',
        'gspot.toml': buildSandboxSettings([]),
    });
    using session = await openSession(sandbox.path);
    await writeEveryGeneratedFile(session, openFileSystem(sandbox.path));
    const previous = await readFile(join(sandbox.path, GSPOT_PATHS.npmProject), 'utf8');
    using _mise = fakeCommands('mise', () =>
        Promise.resolve({
            code: 1,
            stdout: '',
            stderr: 'The requested version is not available.',
            end: 'exited',
            duration: 1,
        }),
    );
    const failure = await runGspot(sandbox.path, ['install', '--json']);
    expect(failure.code).toBe(2);
    expect(JSON.parse(failure.stdout)).toMatchObject({ error: 'tool' });
    for (const [path, content] of Object.entries(files))
        expect(await readFile(join(sandbox.path, path), 'utf8')).toBe(content);
    expect(await readFile(join(sandbox.path, GSPOT_PATHS.npmProject), 'utf8')).toBe(previous);
    expect(existsSync(join(sandbox.path, `${GSPOT_FOLDER}/bun.lock`))).toBe(false);
    expect(existsSync(join(sandbox.path, GSPOT_PATHS.nodeModules))).toBe(false);
});

test('install replaces a damaged Swift grammar before its session reads a Swift file', async () => {
    using _install = spyOn(installers, 'installTools').mockResolvedValue(EMPTY_TOOL_INSTALL);

    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([]),
        ...SWIFT_UI_FILES,
    });
    await using cache = await testdir({ 'gspot/grammars/swift.wasm': 'other bytes' });
    using _request = spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(serveGrammar, { preconnect: fetch.preconnect }),
    );
    const result = await runGspot(sandbox.path, ['install', '--json'], { XDG_CACHE_HOME: cache.path });
    expect(result.code, result.stdout + result.stderr).toBe(0);
    expect(await readFile(join(cache.path, 'gspot/grammars/swift.wasm'))).toStrictEqual(
        await readFile(join(SHARED_GRAMMARS, 'swift.wasm')),
    );
});
