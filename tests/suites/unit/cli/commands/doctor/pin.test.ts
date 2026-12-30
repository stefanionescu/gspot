import { join } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { test, spyOn, expect } from 'bun:test';
import { runGspot } from '#tests/setup/cli/commands.ts';
import { runGitStep } from '#tests/setup/system/git.ts';
import * as inspect from '#cli/tools/programs/inspect.ts';
import cliPackage from '#cli-package' with { type: 'json' };
import { doctorOutputSchema } from '#tests/schemas/setup.ts';
import { prepareLockedSandbox } from '#tests/setup/cli/tools.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test.each([
    { pin: '0.0.1', exitCode: 1, notes: [expect.stringContaining('npm:@gspothq/cli@0.0.1') as string] },
    { pin: cliPackage.version, exitCode: 0, notes: [] },
])('doctor reports the pin $pin with exit code $exitCode', async ({ pin, exitCode, notes }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { tables: '[hooks]\nenabled = false\n' }),
        'mise.toml': `[tools]\n"npm:@gspothq/cli" = "${pin}"\n`,
    });
    using _session = await prepareLockedSandbox(sandbox.path);
    using _tools = spyOn(inspect, 'readToolInspection').mockResolvedValue({ name: 'tool', state: 'ok', path: 'tool' });
    const json = await runGspot(sandbox.path, ['doctor', '--json']);
    expect(json.code, json.stdout + json.stderr).toBe(exitCode);
    expect(doctorOutputSchema.parse(JSON.parse(json.stdout))).toMatchObject({ pin, notes });
    const text = await runGspot(sandbox.path, ['doctor']);
    expect(text.stdout.includes('This repository pins gspot')).toBe(exitCode === 1);
});

test.each(['older', 'invalid'])('check and doctor use an %s lockfile only after Git tracks it', async (kind) => {
    const dependency = { [cliPackage.name]: cliPackage.version };
    const manifest = JSON.stringify({ devDependencies: dependency });
    const lock =
        kind === 'older'
            ? JSON.stringify({
                  packages: {
                      '': { devDependencies: dependency },
                      [`node_modules/${cliPackage.name}`]: { version: '0.0.1' },
                  },
              })
            : '{';
    await using sandbox = await createGitSandbox(
        {
            'gspot.toml': buildSandboxSettings(['sql'], { tables: '[sql]\ndialect = "postgres"\n' }),
            'example.sql': 'SELECT 1;\n',
            'package.json': manifest,
        },
        { commit: true },
    );
    using _tools = spyOn(inspect, 'readToolInspection').mockResolvedValue({ name: 'tool', state: 'ok', path: 'tool' });
    await writeFile(join(sandbox.path, 'package-lock.json'), lock);
    using _session = await prepareLockedSandbox(sandbox.path);
    const root = sandbox.path;
    const check = ['check', '--only', 'sql/keywords', '--json'];
    const doctor = ['doctor', '--json'];
    const local = await runGspot(root, check);
    expect(local.code, local.stdout + local.stderr).toBe(0);
    expect(JSON.parse(local.stdout)).toMatchObject({ checks: [{ check: 'sql/keywords', status: 'passed' }] });
    const initial = await runGspot(root, doctor);
    expect(initial.code, initial.stdout + initial.stderr).toBe(0);
    expect(doctorOutputSchema.parse(JSON.parse(initial.stdout))).toMatchObject({ pin: cliPackage.version, notes: [] });
    runGitStep(root, ['add', 'package-lock.json']);
    const refused = await runGspot(root, check);
    expect(refused.code, refused.stdout + refused.stderr).toBe(2);
    const diagnosis = await runGspot(root, doctor);
    const isOlder = kind === 'older';
    expect(refused.stdout).toContain(isOlder ? 'pins gspot 0.0.1' : 'package-lock.json');
    expect(diagnosis.code, diagnosis.stdout + diagnosis.stderr).toBe(isOlder ? 1 : 2);
    const output: unknown = JSON.parse(diagnosis.stdout);
    const report = isOlder ? doctorOutputSchema.parse(output) : output;
    expect(report).toMatchObject(
        isOlder
            ? { pin: '0.0.1', notes: [expect.stringContaining('0.0.1') as string] }
            : { message: expect.stringContaining('package-lock.json') as string },
    );
});
