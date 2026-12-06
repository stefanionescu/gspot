import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { CLI_BIN } from '#tests/setup/cli/commands.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { changeSandbox } from '#tests/setup/sandboxes/changes.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { SANDBOX_PACKAGES } from '#tests/config/setup/sandboxes.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { assertCheckSample, runCheckOnChanges } from '#tests/setup/cli/samples.ts';
import { CLEAN_SVELTE, SVELTE_CASES, SVELTE_SANDBOX } from '#tests/config/integration/components.ts';

const installedSandbox = createSharedSandbox({
    ...SVELTE_SANDBOX,
    dependencies: { svelte: SANDBOX_PACKAGES.svelte },
});

test('Prettier reports and fixes a Svelte component through the Svelte plugin', async () => {
    const { root } = installedSandbox();
    const path = join(root, 'src/Greeting.svelte');
    await using _change = await changeSandbox(installedSandbox(), {
        files: { 'src/Greeting.svelte': CLEAN_SVELTE.replace('<p>', '<p     >') },
    });

    const looseOutput = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--only', 'format/prettier', '--json'],
        { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
    );
    const loose = { ...looseOutput, report: runReportSchema.parse(JSON.parse(looseOutput.stdout)) };
    expect(loose.code, loose.stdout + loose.stderr).toBe(1);
    expect(loose.report.checks).toMatchObject([
        {
            check: 'format/prettier',
            status: 'failed',
            findings: [matchFields({ file: 'src/Greeting.svelte' })],
        },
    ]);
    const fixed = await spawnCommand([process.execPath, CLI_BIN, 'check', '--fix', '--only', 'format/prettier'], {
        cwd: root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    expect(fixed.code, fixed.stdout + fixed.stderr).toBe(0);
    expect(await readFile(path, 'utf8')).toBe(CLEAN_SVELTE);
});

test.each([...SVELTE_CASES])('$check reports $expected.file and passes after the fix', async (sample) => {
    await assertCheckSample(installedSandbox(), sample, runCheckOnChanges);
});
