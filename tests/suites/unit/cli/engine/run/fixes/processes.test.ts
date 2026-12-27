import { tmpdir } from 'node:os';
import { readdirSync } from 'node:fs';
import { join, delimiter } from 'node:path';
import { test, expect, afterEach } from 'bun:test';
import { setImmediate } from 'node:timers/promises';
import { runFixers } from '#cli/engine/run/fixes.ts';
import { openSession } from '#cli/engine/session.ts';
import { planChecks } from '#cli/engine/plan/checks.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { COPIES_FOLDER } from '#cli/config/repository/git.ts';
import { planSandboxCheck } from '#tests/setup/cli/checks.ts';
import { limitProcess } from '#cli/engine/run/tool-runs/pool.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { fakeNpmTool, fakeToolExecutables } from '#tests/setup/cli/tools.ts';
import { FAKE_TOOL, readCallRecords } from '#tests/setup/system/programs.ts';

// The test files share the process pool in one Bun process, so the pool gets its first size back after each test.
const PROCESS_LIMIT = limitProcess.concurrency;

afterEach(() => {
    limitProcess.concurrency = PROCESS_LIMIT;
});

test('a fixer finds the secondary tool of its check on PATH', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript']),
        'index.js': 'export const value = 1;\n',
    });
    const trace = join(sandbox.path, 'calls.log');
    using session = await openSession(sandbox.path);
    const planned = planSandboxCheck(session, 'javascript/eslint');
    planned.check = {
        ...planned.check,
        fix: [...FAKE_TOOL, '--environment', 'PATH', '--record', trace],
    };
    for (const tool of planned.secondaryTools) if (tool !== 'node') await fakeNpmTool(sandbox.path, tool);
    using _tools = fakeToolExecutables(['node']);
    const fixed = await runFixers({ ...session, generation: CHECK_GENERATION }, [planned], new Map());
    expect(fixed.results).toMatchObject([{ check: 'javascript/eslint', status: 'unchanged' }]);
    const [call] = await readCallRecords(trace);
    expect(call?.environment['PATH']?.split(delimiter)).toContain(join(tmpdir(), 'test-tools'));
});

test('one fixer in 40 scopes limits both active copies and processes', async () => {
    const scopes = Array.from({ length: 40 }, (_, index) => `app-${String(index)}`);
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash'], { scopes: scopes.map((path) => ({ path })) }),
        ...Object.fromEntries(scopes.map((scope) => [`${scope}/run.sh`, 'echo ready\n'])),
    });
    const session = { ...(await openSession(sandbox.path)), generation: CHECK_GENERATION };
    limitProcess.concurrency = 2;
    const plannedChecks = planChecks(session, { stage: 'all', only: ['bash/shfmt'] }).map((planned) => ({
        ...planned,
        check: { ...planned.check, fix: [...FAKE_TOOL] },
    }));
    const running = { processes: 0, most: 0, copies: 0 };
    using _spawn = fakeCommands(process.execPath, async () => {
        const copies = readdirSync(join(sandbox.path, COPIES_FOLDER), { withFileTypes: true }).filter((entry) =>
            entry.isDirectory(),
        );
        running.copies = Math.max(running.copies, copies.length);
        running.processes += 1;
        running.most = Math.max(running.most, running.processes);
        await setImmediate();
        running.processes -= 1;
        return { code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 };
    });
    const fixed = await runFixers(session, plannedChecks, new Map());
    expect(fixed.results.filter(({ status }) => status === 'unchanged')).toHaveLength(scopes.length);
    expect(running.most).toBe(2);
    expect(running.copies).toBe(2);
});
