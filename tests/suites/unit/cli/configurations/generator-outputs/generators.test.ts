import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { testdir, createFileTree } from 'testdirs';
import { openSession } from '#cli/engine/session.ts';
import { commitAll } from '#tests/setup/system/git.ts';
import { readFile, writeFile } from 'node:fs/promises';
import { runCheckCode } from '#cli/engine/run/checks.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { SHIPPED_RUN, planSandboxCheck } from '#tests/setup/cli/checks.ts';
import { FAKE_TOOL, readCallRecords } from '#tests/setup/system/programs.ts';
import { PROJECT_NOTES, GENERATOR_CASES, UNTRACKED_NOTES } from '#tests/config/configurations/shared.ts';

async function prepareGeneratorProject(root: string, scenario: (typeof GENERATOR_CASES)[number]): Promise<void> {
    await createFileTree(root, {
        'gspot.toml': buildSandboxSettings([scenario.configuration], { tables: scenario.tables }),
        'package.json': '{"private":true}\n',
        'schema.txt': 'failure',
        'drizzle.config.ts': '',
        'notes.txt': PROJECT_NOTES,
        [scenario.output]: 'original',
    });
    commitAll(root);
    await writeFile(join(root, scenario.output), 'dirty');
    await writeFile(join(root, 'untracked.txt'), UNTRACKED_NOTES);
}

test.each([...GENERATOR_CASES])(
    '$configuration generator reports a failed run and a stale file and leaves the files unchanged',
    async (scenario) => {
        await using sandbox = await createGitSandbox({});
        await prepareGeneratorProject(sandbox.path, scenario);
        using session = await openSession(sandbox.path);
        const { check, ...plan } = planSandboxCheck(session, scenario.check);
        const command = [
            process.execPath,
            join(import.meta.dir, '../../../../../setup/programs/fakes/generator.ts'),
            scenario.output,
        ];
        const planned = { ...plan, check: { ...check, command } };
        const checkSession = { ...session, generation: CHECK_GENERATION };
        const code = SHIPPED_RUN.selectCheckCode(planned.check);
        const error = await captureRejection(runCheckCode(checkSession, planned, code, {}));
        expect(error).toMatchObject({ name: 'CheckStop', status: 'error' });
        expect(error.message).toContain('Generation failed\nfailure');
        await writeFile(join(sandbox.path, 'schema.txt'), 'changed');
        const stale = await runCheckCode(checkSession, planned, code, {});
        expect(stale.findings.map(({ check, file, rule }) => ({ check, file, rule }))).toStrictEqual([
            { check: scenario.check, file: scenario.output, rule: 'stale' },
        ]);
        await writeFile(join(sandbox.path, 'schema.txt'), 'dirty');
        const fresh = await runCheckCode(checkSession, planned, code, {});
        expect(fresh.findings).toStrictEqual([]);
        expect(await readFile(join(sandbox.path, scenario.output), 'utf8')).toBe('dirty');
        expect(await readFile(join(sandbox.path, 'notes.txt'), 'utf8')).toBe(PROJECT_NOTES);
        expect(await readFile(join(sandbox.path, 'untracked.txt'), 'utf8')).toBe(UNTRACKED_NOTES);
    },
);

test.each([
    { output: 'node_modules/.cache/state.txt', status: 'passed', findings: [] },
    { output: '.cache/state.txt', status: 'failed', findings: [{ file: '.cache/state.txt', rule: 'stale' }] },
])('a generator writing $output returns $status', async ({ output, status, findings }) => {
    await using records = await testdir();
    const trace = join(records.path, 'calls');
    await using sandbox = await createGitSandbox({});
    const scenario = GENERATOR_CASES[0];
    await prepareGeneratorProject(sandbox.path, scenario);
    using session = await openSession(sandbox.path);
    const { check, ...plan } = planSandboxCheck(session, scenario.check);
    const command = [...FAKE_TOOL, '--record', trace, '--write', `${output}=state`];
    const planned = { ...plan, check: { ...check, command } };
    const result = await runCheckCode(
        { ...session, generation: CHECK_GENERATION },
        planned,
        SHIPPED_RUN.selectCheckCode(planned.check),
        {},
    );
    expect(await readCallRecords(trace)).toHaveLength(1);
    expect(result).toMatchObject({ check: scenario.check, scope: '', status, findings });
});
