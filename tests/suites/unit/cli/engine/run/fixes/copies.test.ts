import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { stringify } from '@decimalturn/toml-patch';
import { runFixers } from '#cli/engine/run/fixes.ts';
import { openSession } from '#cli/engine/session.ts';
import { FIXER_CHECK } from '#tests/config/engine/run.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { isWindows } from '#tests/setup/system/platform.ts';
import { planSandboxCheck } from '#tests/setup/cli/checks.ts';
import { waitForFile } from '#tests/setup/system/processes.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { stat, chmod, unlink, readFile, writeFile } from 'node:fs/promises';
import { FAKE_TOOL, readCallRecords } from '#tests/setup/system/programs.ts';

const FIXER_SETTINGS = stringify({
    configurations: [],
    command_check: [{ ...FIXER_CHECK, command: FAKE_TOOL, fix: [...FAKE_TOOL, '--exit', '3'] }],
});

test('a fix in a copy writes only the selected file back and removes the copy', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': FIXER_SETTINGS,
        'source.txt': 'original',
        'unowned.json': '{}',
    });

    using session = { ...(await openSession(sandbox.path)), generation: CHECK_GENERATION };
    const trace = join(sandbox.path, 'workspace-path');
    const fixer = planSandboxCheck(session, 'sandbox/fixer');
    const fix = [
        ...FAKE_TOOL,
        '--refuse-file',
        'unowned.json',
        '--record',
        trace,
        '--write',
        'source.txt=corrected',
        '--exit',
        '3',
    ];
    const planned = { ...fixer, check: { ...fixer.check, fix, run_in_copy: true, exit_codes: [3] } };
    const result = await runFixers(session, [planned], new Map());
    expect(result.results).toMatchObject([{ status: 'changed', changed: ['source.txt'] }]);
    expect(await readFile(join(sandbox.path, 'source.txt'), 'utf8')).toBe('corrected');
    const [call] = await readCallRecords(trace);
    expect(existsSync(call?.cwd ?? '')).toBe(false);
});

test('a fixer in a copy that deletes a file deletes it from the working tree', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': FIXER_SETTINGS, 'source.txt': 'original' });
    using session = { ...(await openSession(sandbox.path)), generation: CHECK_GENERATION };
    const fixer = planSandboxCheck(session, 'sandbox/fixer');
    const fix = [...FAKE_TOOL, '--delete', 'source.txt'];
    const fixed = await runFixers(
        session,
        [{ ...fixer, check: { ...fixer.check, fix, run_in_copy: true } }],
        new Map(),
    );
    expect(fixed.changed).toStrictEqual(['source.txt']);
    expect(existsSync(join(sandbox.path, 'source.txt'))).toBe(false);
});

test.each(['write', 'delete', 'create'])('a concurrent %s wins while a fixer is running', async (action) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': FIXER_SETTINGS, 'source.txt': 'original' });
    using session = { ...(await openSession(sandbox.path)), generation: CHECK_GENERATION };
    const planned = planSandboxCheck(session, 'sandbox/fixer');
    const target = join(sandbox.path, 'source.txt');
    const ready = join(sandbox.path, 'ready');
    const resume = join(sandbox.path, 'resume');
    const fix = [...FAKE_TOOL, '--write', 'source.txt=candidate', '--mark', ready, '--until', resume];
    if (action === 'create') {
        await unlink(target);
        planned.files = [];
        planned.triggerPaths = ['source.txt'];
    }
    const pending = runFixers(session, [{ ...planned, check: { ...planned.check, fix } }], new Map());
    try {
        expect(await waitForFile(ready)).toBe(true);
        if (action === 'delete') await unlink(target);
        else await writeFile(target, 'edited while running');
    } finally {
        await writeFile(resume, '');
    }
    const report = await pending;
    expect(report.results).toMatchObject([
        { status: 'failed', changed: [], note: expect.stringContaining('source.txt') as string },
    ]);
    expect(report.changed).toStrictEqual([]);
    const content = existsSync(target) ? await readFile(target, 'utf8') : undefined;
    expect(content).toBe(action === 'delete' ? undefined : 'edited while running');
});

test.skipIf(isWindows)('a mode change during a successful fix prevents the replacement', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': FIXER_SETTINGS, 'source.txt': 'original' });
    using session = { ...(await openSession(sandbox.path)), generation: CHECK_GENERATION };
    const planned = planSandboxCheck(session, 'sandbox/fixer');
    const target = join(sandbox.path, 'source.txt');
    const ready = join(sandbox.path, 'ready');
    const resume = join(sandbox.path, 'resume');
    const fix = [...FAKE_TOOL, '--write', 'source.txt=candidate', '--mark', ready, '--until', resume];
    await chmod(target, 0o644);
    const pending = runFixers(session, [{ ...planned, check: { ...planned.check, fix } }], new Map());
    try {
        expect(await waitForFile(ready)).toBe(true);
        await chmod(target, 0o755);
    } finally {
        await writeFile(resume, '');
    }
    const report = await pending;
    expect(report.results).toMatchObject([{ status: 'failed', changed: [] }]);
    expect(await readFile(target, 'utf8')).toBe('original');
    const { mode } = await stat(target);
    expect(mode & 0o777).toBe(0o755);
});

test.each([
    { runInCopy: true, case: 'with run_in_copy' },
    { runInCopy: false, case: 'without run_in_copy' },
])('a failed fixer preserves deleted files and drops new files $case', async ({ runInCopy }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': FIXER_SETTINGS, 'source.txt': 'original' });
    using session = { ...(await openSession(sandbox.path)), generation: CHECK_GENERATION };
    const planned = planSandboxCheck(session, 'sandbox/fixer');
    const trace = join(sandbox.path, 'trace');
    const fix = [
        ...FAKE_TOOL,
        '--write',
        'new.txt=unexpected',
        '--delete',
        'source.txt',
        '--record',
        trace,
        '--exit',
        '3',
    ];
    const report = await runFixers(
        session,
        [{ ...planned, triggerPaths: ['new.txt'], check: { ...planned.check, fix, run_in_copy: runInCopy } }],
        new Map(),
    );
    expect(report.results).toMatchObject([{ status: 'failed', changed: [] }]);
    expect(report.changed).toStrictEqual([]);
    expect(await readFile(join(sandbox.path, 'source.txt'), 'utf8')).toBe('original');
    expect(existsSync(join(sandbox.path, 'new.txt'))).toBe(false);
    const calls = await readCallRecords(trace);
    expect(calls).toHaveLength(1);
    expect(existsSync(calls[0]!.cwd)).toBe(false);
});

test.each([
    { name: 'unknown configuration', placeholder: '{config_file:missing}', copy: false },
    { name: 'absent pointer in a project copy', placeholder: '{pointer:missing.config.js}', copy: false },
    { name: 'absent pointer in a file copy', placeholder: '{pointer:missing.config.js}', copy: true },
])('$name fails only its fixer', async ({ placeholder, copy }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': FIXER_SETTINGS, 'source.txt': 'original' });
    using session = { ...(await openSession(sandbox.path)), generation: CHECK_GENERATION };
    const planned = planSandboxCheck(session, 'sandbox/fixer');
    const missing = { ...planned, check: { ...planned.check, fix: [...FAKE_TOOL, placeholder], run_in_copy: copy } };
    const next = {
        ...planned,
        check: { ...planned.check, id: 'project/later', fix: [...FAKE_TOOL, '--write', 'source.txt=corrected'] },
    };
    const report = await runFixers(session, [missing, next], new Map());
    expect(report.results).toMatchObject([
        { status: 'failed', changed: [], note: expect.stringContaining('missing') as string },
        { status: 'changed', changed: ['source.txt'] },
    ]);
    expect(await readFile(join(sandbox.path, 'source.txt'), 'utf8')).toBe('corrected');
});
