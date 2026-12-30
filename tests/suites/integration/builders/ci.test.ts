import { test, expect } from 'bun:test';
import type { CiProvider } from '#cli/types/repository.ts';
import { runPipelineScript } from '#tests/setup/cli/pipelines.ts';
import { SETUP_CASES } from '#tests/config/integration/general.ts';
import { LINUX_PIPELINE } from '#tests/config/setup/configurations.ts';
import { SETUP_ARGUMENTS, MISE_EXEC_VARIABLE } from '#tests/config/setup/programs.ts';

test.each([...SETUP_CASES])(
    'the %s job keeps setup exit %i and literal arguments before gspot',
    async (provider, setupExit) => {
        const result = await runPipelineScript(provider, LINUX_PIPELINE, { setupExit });
        expect(result.code, result.stdout + result.stderr).toBe(setupExit);
        expect(result.stdout).toBe('setup out\n');
        expect(result.stderr).toBe('setup err\n');
        const gspotCalls = setupExit === 0 ? [['install'], ['check', '--base', '']] : [];
        expect(result.calls.map((call) => call.arguments)).toStrictEqual([[...SETUP_ARGUMENTS], ...gspotCalls]);
        const underMise = result.calls.filter((call) => call.environment[MISE_EXEC_VARIABLE] === '1');
        expect(underMise.map((call) => call.arguments[0])).toStrictEqual(setupExit === 0 ? ['check'] : []);
    },
);

test('the GitLab job compares with the merge request base, or else with the commit before the push', async () => {
    const pushed = await runPipelineScript('gitlab', LINUX_PIPELINE, {
        env: { CI_MERGE_REQUEST_DIFF_BASE_SHA: '', CI_COMMIT_BEFORE_SHA: 'before' },
    });
    expect(pushed.code).toBe(0);
    expect(pushed.calls.map((call) => call.arguments)).toStrictEqual([['install'], ['check', '--base', 'before']]);
    const merged = await runPipelineScript('gitlab', LINUX_PIPELINE, {
        env: { CI_MERGE_REQUEST_DIFF_BASE_SHA: 'target', CI_COMMIT_BEFORE_SHA: 'before' },
    });
    expect(merged.code).toBe(0);
    expect(merged.calls.map((call) => call.arguments)).toStrictEqual([['install'], ['check', '--base', 'target']]);
});

test.each<[CiProvider, string, string[][]]>([
    ['github', 'tests', [['install'], ['check', '--only', 'vitest/tests']]],
    [
        'gitlab',
        'gspot',
        [['install'], ['check', '--base', 'before', '--skip', 'vitest/tests'], ['check', '--only', 'vitest/tests']],
    ],
])('the %s job %s runs the test checks without a base', async (provider, job, calls) => {
    const result = await runPipelineScript(
        provider,
        { ...LINUX_PIPELINE, testChecks: ['vitest/tests'] },
        { env: { CI_MERGE_REQUEST_DIFF_BASE_SHA: '', CI_COMMIT_BEFORE_SHA: 'before' }, job },
    );
    expect(result.code, result.stdout + result.stderr).toBe(0);
    expect(result.calls.map((call) => call.arguments)).toStrictEqual(calls);
});

test('the GitLab job keeps its untracked cache folder out of the install check', async () => {
    const result = await runPipelineScript('gitlab', LINUX_PIPELINE, {
        env: { CI_MERGE_REQUEST_DIFF_BASE_SHA: '', CI_COMMIT_BEFORE_SHA: '' },
        untracked: '.cache/mise/data/tool',
    });
    expect(result.code, result.stdout + result.stderr).toBe(0);
    expect(result.calls.map((call) => call.arguments)).toStrictEqual([['install'], ['check', '--base', '']]);
});

test.each(['github', 'gitlab'] as const)(
    'a failed install of gspot stops the %s job before gspot runs',
    async (provider) => {
        const failed = await runPipelineScript(provider, LINUX_PIPELINE, {
            env: { CI_MERGE_REQUEST_DIFF_BASE_SHA: '', CI_COMMIT_BEFORE_SHA: '' },
            installExit: 7,
        });
        expect(failed).toMatchObject({ code: 7, calls: [] });
    },
);
