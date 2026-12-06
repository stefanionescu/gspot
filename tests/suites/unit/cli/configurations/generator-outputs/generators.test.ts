import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { openSession } from '#cli/engine/session.ts';
import { commitAll } from '#tests/setup/system/git.ts';
import { readFile, writeFile } from 'node:fs/promises';
import { runCheckCode } from '#cli/engine/run/checks.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { SHIPPED_RUN, planSandboxCheck } from '#tests/setup/cli/checks.ts';
import { PROJECT_NOTES, GENERATOR_CASES, UNTRACKED_NOTES } from '#tests/config/configurations/shared.ts';

async function prepareGeneratorCheck(root: string, scenario: (typeof GENERATOR_CASES)[number]) {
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
    const session = await openSession(root);
    const input = planSandboxCheck(session, scenario.check);
    return {
        session,
        planned: {
            ...input,
            check: {
                ...input.check,
                command: [
                    process.execPath,
                    join(import.meta.dir, '../../../../../setup/programs/fakes/generator.ts'),
                    scenario.output,
                ],
            },
        },
    };
}

test.each([...GENERATOR_CASES])(
    '$configuration generator reports a failed run and a stale file and leaves the files unchanged',
    async (row) => {
        await using sandbox = await createGitSandbox({});
        const { session, planned } = await prepareGeneratorCheck(sandbox.path, row);
        const checkSession = { ...session, generation: CHECK_GENERATION };
        const code = SHIPPED_RUN.selectCheckCode(planned.check);
        const error = await captureRejection(runCheckCode(checkSession, planned, code, {}));
        expect(error).toMatchObject({ name: 'CheckStop', status: 'error' });
        expect(error.message).toContain('Generation failed\nfailure');
        await writeFile(join(sandbox.path, 'schema.txt'), 'changed');
        const stale = await runCheckCode(checkSession, planned, code, {});
        expect(stale.findings.map(({ check, file, rule }) => ({ check, file, rule }))).toStrictEqual([
            { check: row.check, file: row.output, rule: 'stale' },
        ]);
        await writeFile(join(sandbox.path, 'schema.txt'), 'dirty');
        const fresh = await runCheckCode(checkSession, planned, code, {});
        expect(fresh.findings).toStrictEqual([]);
        expect(await readFile(join(sandbox.path, row.output), 'utf8')).toBe('dirty');
        expect(await readFile(join(sandbox.path, 'notes.txt'), 'utf8')).toBe(PROJECT_NOTES);
        expect(await readFile(join(sandbox.path, 'untracked.txt'), 'utf8')).toBe(UNTRACKED_NOTES);
    },
);

test('a generator that writes under node_modules reports nothing stale', async () => {
    await using sandbox = await createGitSandbox({});
    const { session, planned } = await prepareGeneratorCheck(sandbox.path, GENERATOR_CASES[0]);
    const command = [
        process.execPath,
        join(import.meta.dir, '../../../../../setup/programs/fakes/tool.ts'),
        '--write',
        'node_modules/.cache/state.txt=state',
    ];
    const check = { ...planned, check: { ...planned.check, command } };
    const result = await runCheckCode(
        { ...session, generation: CHECK_GENERATION },
        check,
        SHIPPED_RUN.selectCheckCode(check.check),
        {},
    );
    expect(result.findings).toStrictEqual([]);
});
