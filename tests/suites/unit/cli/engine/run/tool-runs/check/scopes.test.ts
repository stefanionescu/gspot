import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import { planChecks } from '#cli/engine/plan/checks.ts';
import { buildRunOptions } from '#tests/setup/cli/run.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { fakeToolExecutables } from '#tests/setup/cli/tools.ts';
import { CHILD_SCOPE_SETTINGS } from '#tests/config/engine/run.ts';
import { runCommandCheck } from '#cli/engine/run/tool-runs/check.ts';
import { buildProcessResult } from '#tests/setup/system/processes.ts';
import { runChecks, buildCheckSession } from '#cli/engine/run/checks.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { BROKEN_IF_SCRIPT, SWIFT_VALUE_SOURCE } from '#tests/config/setup/languages.ts';
import { buildSandboxSettings, BASH_SYNTAX_PUSH_CHECK } from '#tests/setup/cli/settings.ts';

test('a command in a scope runs in the scope folder with paths relative to it', async () => {
    const scope = 'apps/café [web]';
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['swift'], { scopes: [{ path: scope }] }),
        '--config=x.swift': SWIFT_VALUE_SOURCE,
        [`${scope}/--config=x.swift`]: 'let value = 2\n',
    });
    using resources = new DisposableStack();
    const session = resources.use(await openSession(sandbox.path));
    resources.use(fakeToolExecutables(['swiftlint']));
    const calls: Array<{ cwd: string; files: string[] }> = [];
    using _spawn = fakeCommands().mockImplementation((command, options) => {
        calls.push({ cwd: options.cwd, files: command.filter((argument) => argument.endsWith('.swift')) });
        return Promise.resolve(buildProcessResult({ stdout: '[]' }));
    });
    const plannedChecks = planChecks(session, { stage: 'commit', only: ['swift/swiftlint'] });
    expect(plannedChecks.map((check) => check.scope.path)).toStrictEqual(['', scope]);
    for (const check of plannedChecks) {
        check.check = { ...check.check, runs: 'scope' };
        expect(await runCommandCheck(buildCheckSession(session, CHECK_GENERATION), check)).toMatchObject({
            status: 'passed',
        });
    }
    expect(calls).toStrictEqual([
        { cwd: sandbox.path, files: ['./--config=x.swift'] },
        { cwd: join(sandbox.path, scope), files: ['./--config=x.swift'] },
    ]);
});

test('a command check at the root checks a changed file of a child scope once', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { ...CHILD_SCOPE_SETTINGS, tables: BASH_SYNTAX_PUSH_CHECK }),
        'api/source.sh': BROKEN_IF_SCRIPT,
        'web/source.sh': 'echo sibling\n',
    });

    const options = buildRunOptions({
        stage: 'push',
        only: ['project/bash-syntax'],
        selection: { content: 'working-tree', paths: ['api/source.sh'] },
    });
    const failed = await runChecks(await openSession(sandbox.path), options);
    expect(failed.report.exitCode).toBe(1);
    expect(failed.report.checks).toMatchObject([
        { check: 'project/bash-syntax', scope: '', fileCount: 1, status: 'failed' },
    ]);
});
