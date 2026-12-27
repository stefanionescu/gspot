import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { symlink } from 'node:fs/promises';
import { openSession } from '#cli/engine/session.ts';
import { compareText } from '#cli/system/text/order.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { fakeToolExecutables } from '#tests/setup/cli/tools.ts';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import type { RunOptions, RunSelection } from '#cli/types/engine.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { IGNORE_FILE_FINDING } from '#tests/config/setup/configurations.ts';
import { GITLEAKS_IGNORE_FILE } from '#cli/config/configurations/secrets.ts';
import { commitAll, runGitStep, writeIndexEntries } from '#tests/setup/system/git.ts';

import {
    IGNORE_FILE_CASES,
    GITLEAKS_SELECTION,
    LARGE_NOTES_SAMPLE,
    COVERED_IGNORE_FILE_SAMPLE,
} from '#tests/config/configurations/general/secrets.ts';

/**
Open the session of a Gitleaks run, and fake Gitleaks so that it prints a report and exits as the test says, by default
with an empty report. The resources close the session and the fakes.
*/
async function openGitleaksSession(root: string, resources: DisposableStack, { code = 0, stdout = '[]' } = {}) {
    const session = resources.use(await openSession(root));
    resources.use(fakeToolExecutables(['gitleaks']));
    const spawn = resources.use(
        fakeCommands('gitleaks', () => Promise.resolve({ code, stdout, stderr: '', end: 'exited', duration: 1 })),
    );
    return { session, spawn };
}

test('the directory scan opens only selected regular files and removes the copy', async () => {
    const { selected, files } = GITLEAKS_SELECTION;
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['secrets']), ...files });
    runGitStep(sandbox.path, ['add', '-f', 'dist/forced.js']);
    await symlink('outside.js', join(sandbox.path, 'redirect.js'));
    using session = await openSession(sandbox.path);
    await writeEveryGeneratedFile(session, openFileSystem(sandbox.path));
    using fake = fakeToolExecutables(['gitleaks']);
    let scanned: string[] = [];
    let bytes: Buffer | undefined;
    using spawn = fakeCommands('gitleaks', (_command, options) => {
        const { cwd } = options;
        scanned = readdirSync(cwd, { recursive: true, withFileTypes: true })
            .filter((entry) => !entry.isDirectory())
            .map((entry) =>
                join(entry.parentPath, entry.name)
                    .slice(cwd.length + 1)
                    .normalize('NFC')
                    .replaceAll('\\', '/'),
            )
            .toSorted(compareText);
        bytes = readFileSync(join(cwd, 'match.bin'));
        return Promise.resolve({ code: 0, stdout: '[]', stderr: '', end: 'exited', duration: 1 });
    });
    const paths = [...selected, 'redirect.js'];
    const result = await runSandboxChecks(session, { only: ['secrets/gitleaks-staged'], paths, pathArguments: paths });
    expect(result.report.checks).toMatchObject([{ status: 'passed', fileCount: selected.length }]);
    expect(scanned).toStrictEqual([...selected]);
    expect(bytes).toStrictEqual(Buffer.from(files['match.bin']));
    expect(spawn).toHaveBeenCalledTimes(1);
    const [command, options] = spawn.mock.calls[0]!;
    expect(command.slice(1, 3)).toStrictEqual(['dir', '--no-banner']);
    expect(command.at(-1)).toBe('.');
    expect(command).toContain('--redact');
    expect(command[command.indexOf('--config') + 1]).toStartWith(sandbox.path);
    expect(options.cwd).not.toBe(sandbox.path);
    expect(existsSync(options.cwd)).toBe(false);
});

test('gitleaks-pushed skips an empty range', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['secrets']),
        'source.js': 'export const value = 1;\n',
    });
    using resources = new DisposableStack();
    const session = resources.use(await openSession(sandbox.path));
    resources.use(fakeToolExecutables(['gitleaks']));
    const spawn = resources.use(fakeCommands());
    const result = await runSandboxChecks(session, {
        stage: 'push',
        only: ['secrets/gitleaks-pushed'],
        selection: { content: 'working-tree', commits: [] },
    });
    expect(result.report.checks).toMatchObject([
        { check: 'secrets/gitleaks-pushed', status: 'skipped', cause: 'condition' },
    ]);
    expect(spawn).not.toHaveBeenCalled();
});

test('both Gitleaks checks read a file over repository.max_file_kilobytes', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['secrets'], { tables: LARGE_NOTES_SAMPLE.tables }),
    });
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    commitAll(sandbox.path);
    await createFileTree(sandbox.path, LARGE_NOTES_SAMPLE.files);
    commitAll(sandbox.path, 'docs: add notes');
    using resources = new DisposableStack();
    const stdout = JSON.stringify(LARGE_NOTES_SAMPLE.report);
    const { session } = await openGitleaksSession(sandbox.path, resources, { code: 1, stdout });
    const runs: Array<Partial<RunOptions>> = [
        { stage: 'commit', only: ['secrets/gitleaks-staged'], selection: { content: 'index', paths: ['notes.md'] } },
        { only: ['secrets/gitleaks-pushed'] },
    ];
    for (const options of runs) {
        const result = await runSandboxChecks(session, options);
        expect(result.report.checks).toMatchObject([{ status: 'failed', findings: [...LARGE_NOTES_SAMPLE.findings] }]);
    }
});

test('gitleaks-staged runs Gitleaks on a staged file whose name is not UTF-8', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['secrets']) });
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    commitAll(sandbox.path);
    writeIndexEntries(sandbox.path, 'gspot.toml', String.raw`"notes-\377.md"`, [0]);
    using resources = new DisposableStack();
    const { session, spawn } = await openGitleaksSession(sandbox.path, resources);
    const result = await runSandboxChecks(session, {
        stage: 'commit',
        only: ['secrets/gitleaks-staged'],
        selection: { content: 'index', paths: [] },
    });
    expect(result.report.checks).toMatchObject([{ check: 'secrets/gitleaks-staged', status: 'passed' }]);
    expect(spawn.mock.calls.map(([command]) => command.includes('--staged'))).toStrictEqual([true]);
});

test('gitleaks-pushed reports a .gitleaksignore at the root as a failure of the whole check', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['secrets']),
        [GITLEAKS_IGNORE_FILE]: 'notes.md:generic-api-key:1\n',
    });
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    using resources = new DisposableStack();
    const { session } = await openGitleaksSession(sandbox.path, resources);
    const pushed: RunSelection = { content: 'commit', commits: ['selected'], range: ['selected'] };
    const result = await runSandboxChecks(session, {
        stage: 'push',
        only: ['secrets/gitleaks-pushed'],
        selection: pushed,
    });
    expect(result.report.checks).toMatchObject([{ status: 'failed', findings: [IGNORE_FILE_FINDING] }]);
});

test.each(IGNORE_FILE_CASES)('gitleaks-staged reads a .gitleaksignore that is $name as Gitleaks does', async (kind) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['secrets']), ...kind.files });
    for (const [path, target] of Object.entries(kind.links)) await symlink(target, join(sandbox.path, path));
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    using resources = new DisposableStack();
    const { session } = await openGitleaksSession(sandbox.path, resources);
    const result = await runSandboxChecks(session, { stage: 'commit', only: ['secrets/gitleaks-staged'] });
    expect(result.report.checks).toMatchObject([{ status: kind.status, findings: [...kind.findings] }]);
});

test('gitleaks-staged reports a .gitleaksignore under a path-only ignore and a generated mark', async () => {
    const { tables, files, status, findings } = COVERED_IGNORE_FILE_SAMPLE;
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['secrets'], { tables }),
        ...files,
    });
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    commitAll(sandbox.path);
    using resources = new DisposableStack();
    const { session } = await openGitleaksSession(sandbox.path, resources);
    const runs: Array<Partial<RunOptions>> = [
        {
            stage: 'commit',
            only: ['secrets/gitleaks-staged'],
            selection: { content: 'index', paths: [GITLEAKS_IGNORE_FILE] },
        },
        { stage: 'commit', only: ['secrets/gitleaks-staged'] },
    ];
    for (const options of runs) {
        const result = await runSandboxChecks(session, options);
        expect(result.report.checks).toMatchObject([{ status, findings: [...findings] }]);
    }
});
