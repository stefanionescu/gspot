import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { stringify } from '@decimalturn/toml-patch';
import { openSession } from '#cli/engine/session.ts';
import { runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { listFindingRows } from '#tests/setup/cli/commands.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { REPOSITORY_ROOT } from '#tests/setup/runner/run-folder.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test('after --fix, the checks read the fixed file', async () => {
    const tables = stringify({
        command_check: [
            {
                id: 'project/defects',
                stage: 'commit',
                paths: ['notes.txt'],
                command: [
                    process.execPath,
                    join(REPOSITORY_ROOT, 'tests/setup/programs/checks/search.ts'),
                    '--text',
                    'defect',
                    '--report',
                    'line',
                    '--',
                    '{files}',
                ],
                fix: [
                    process.execPath,
                    join(REPOSITORY_ROOT, 'tests/setup/programs/checks/replacement.ts'),
                    'passing defect',
                    'fixed',
                    '{files}',
                ],
                output: { format: 'regex', pattern: String.raw`^(?<file>[^:]+):(?<line>\d+):(?<message>.*)$` },
            },
        ],
    });
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { rules: true, tables }),
        'notes.txt': 'passing defect\nlasting defect\n',
    });
    const unfixed = await runSandboxChecks(sandbox.path, { only: ['project/defects'] });
    expect(listFindingRows(unfixed.report)).toStrictEqual([
        { file: 'notes.txt', line: 1, rule: undefined },
        { file: 'notes.txt', line: 2, rule: undefined },
    ]);
    const fixed = await runSandboxChecks(sandbox.path, { only: ['project/defects'], fix: true });
    expect(fixed.report.exitCode).toBe(1);
    expect(listFindingRows(fixed.report)).toStrictEqual([{ file: 'notes.txt', line: 2, rule: undefined }]);
    expect(fixed.fixes?.results).toMatchObject([{ status: 'changed', changed: ['notes.txt'] }]);
});

test('a fix run rereads the repository and keeps the package scopes it found', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['docs'], { level: 'all' }),
        'package.json': '{"name":"root","private":true,"scripts":{"root":"true"}}',
        'README.md': 'Run `bun run root`.\n',
        'app/package.json': '{"name":"app","private":true,"scripts":{"child":"true"}}',
        'app/README.md': 'Run `bun run child`.\n',
        'app/main.js': 'export const ready = true;\n',
    });
    using session = await openSession(sandbox.path);
    expect(session.repository.scopeFolders.map(({ path }) => path)).toStrictEqual(['', 'app']);
    const unchanged = await runSandboxChecks(session, { only: ['docs/missing-paths'] });
    const fixed = await runSandboxChecks(session.root, { only: ['docs/missing-paths'], fix: true });
    expect(unchanged.report.exitCode).toBe(0);
    expect(fixed.report.exitCode, JSON.stringify(fixed.report.checks)).toBe(0);
    expect(fixed.report.checks.map(({ scope, status, findings }) => ({ scope, status, findings }))).toStrictEqual(
        unchanged.report.checks.map(({ scope, status, findings }) => ({ scope, status, findings })),
    );
});

test('checks read a new file inventory after a fixer creates a source and leave the session they got as it was', async () => {
    const tables = stringify({
        command_check: [
            {
                id: 'project/inventory',
                stage: 'commit',
                paths: ['*.txt'],
                command: [
                    process.execPath,
                    join(REPOSITORY_ROOT, 'tests/setup/programs/checks/arguments.ts'),
                    '--includes',
                    'added.txt',
                    '--',
                    '{files}',
                ],
                fix: [
                    process.execPath,
                    join(REPOSITORY_ROOT, 'tests/setup/programs/fakes/tool.ts'),
                    '--text',
                    'created',
                    'added.txt',
                ],
            },
        ],
    });
    await using sandbox = await createGitSandbox({
        'source.txt': 'input',
        'gspot.toml': buildSandboxSettings([], { rules: true, tables }),
    });

    using session = await openSession(sandbox.path);
    const result = await runSandboxChecks(session, { stage: 'commit', fix: true, only: ['project/inventory'] });
    expect(result.report.exitCode).toBe(0);
    expect(result.report.checks[0]!.fileCount).toBe(2);
    expect(session.repository.files.map((file) => file.path)).toStrictEqual(['gspot.toml', 'source.txt']);
});
