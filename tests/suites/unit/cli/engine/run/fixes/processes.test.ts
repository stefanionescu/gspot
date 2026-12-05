import { tmpdir } from 'node:os';
import { test, expect } from 'bun:test';
import { join, delimiter } from 'node:path';
import { getTool } from '#cli/manifests/tools.ts';
import { setImmediate } from 'node:timers/promises';
import { runFixers } from '#cli/engine/run/fixes.ts';
import { openSession } from '#cli/engine/session.ts';
import { planChecks } from '#cli/engine/plan/checks.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { buildCheckSession } from '#cli/engine/run/checks.ts';
import { planSandboxCheck } from '#tests/setup/cli/checks.ts';
import { fakeToolExecutables } from '#tests/setup/cli/tools.ts';
import { selectCheckCode } from '#cli/configurations/registry.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { buildProcessResult } from '#tests/setup/system/processes.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { readCallRecords, buildProgramCommand } from '#tests/setup/system/programs.ts';

test('a fixer finds the secondary tool of its check on PATH', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript']),
        'index.js': 'export const value = 1;\n',
    });
    const trace = join(sandbox.path, 'calls.log');
    const session = await openSession(sandbox.path);
    const planned = planSandboxCheck(session, 'javascript/eslint');
    planned.check = {
        ...planned.check,
        fix: buildProgramCommand('fakes/tool', '--environment', 'PATH', '--record', trace),
    };
    using _tools = fakeToolExecutables([getTool(readConfigurations().values(), 'node')]);
    const fixed = await runFixers(buildCheckSession(session, CHECK_GENERATION), [planned], selectCheckCode);
    expect(fixed.results).toMatchObject([{ check: 'javascript/eslint', status: 'unchanged' }]);
    const [call] = await readCallRecords(trace);
    expect(call?.environment['PATH']?.split(delimiter)).toContain(join(tmpdir(), 'test-tools'));
});

test('one fixer in 40 scopes runs no more processes at once than the process pool allows', async () => {
    const scopes = Array.from({ length: 40 }, (_, index) => `app-${String(index)}`);
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash'], { scopes: scopes.map((path) => ({ path })) }),
        ...Object.fromEntries(scopes.map((scope) => [`${scope}/run.sh`, 'echo ready\n'])),
    });
    const session = buildCheckSession(await openSession(sandbox.path), CHECK_GENERATION);
    session.limitProcess.concurrency = 2;
    const fix = buildProgramCommand('fakes/tool');
    const planned = planChecks(session, { stage: 'all', only: ['bash/shfmt'] }).map((check) => ({
        ...check,
        check: { ...check.check, fix },
    }));
    const running = { processes: 0, most: 0 };
    using _spawn = fakeCommands(process.execPath, async () => {
        running.processes += 1;
        running.most = Math.max(running.most, running.processes);
        await setImmediate();
        running.processes -= 1;
        return buildProcessResult();
    });
    const fixed = await runFixers(session, planned, selectCheckCode);
    expect(fixed.results.filter(({ status }) => status === 'unchanged')).toHaveLength(scopes.length);
    expect(running.most).toBe(2);
});
