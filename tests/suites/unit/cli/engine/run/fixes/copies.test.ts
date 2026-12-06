import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { stringify } from '@decimalturn/toml-patch';
import { runFixers } from '#cli/engine/run/fixes.ts';
import { openSession } from '#cli/engine/session.ts';
import { FIXER_CHECK } from '#tests/config/engine/run.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { planSandboxCheck } from '#tests/setup/cli/checks.ts';
import { readCallRecords } from '#tests/setup/system/programs.ts';
import { REPOSITORY_ROOT } from '#tests/setup/runner/run-folder.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

const FAKE_TOOL = [process.execPath, join(REPOSITORY_ROOT, 'tests/setup/programs/fakes/tool.ts')];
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

    const session = { ...(await openSession(sandbox.path)), generation: CHECK_GENERATION };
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
    const session = { ...(await openSession(sandbox.path)), generation: CHECK_GENERATION };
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
