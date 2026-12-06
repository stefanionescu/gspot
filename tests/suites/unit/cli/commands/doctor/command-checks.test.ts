import { test, expect } from 'bun:test';
import { stringify } from '@decimalturn/toml-patch';
import { runGspot } from '#tests/setup/cli/commands.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { doctorOutputSchema } from '#tests/schemas/setup.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test('doctor and gspot check both report the missing program of a command check', async () => {
    const program = 'node_modules/.bin/link-checker';
    const tables = stringify({
        command_check: [{ id: 'docs/dead-links', command: [program, '{file}'], paths: ['*.md'], stage: 'commit' }],
    });
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { tables }),
        'README.md': '# Example\n',
    });
    const doctor = await runGspot(sandbox.path, ['doctor', '--json']);
    expect(doctor.code, doctor.stdout + doctor.stderr).toBe(1);
    expect(
        doctorOutputSchema.parse(JSON.parse(doctor.stdout)).tools.find(({ name }) => name === program),
    ).toMatchObject({
        name: program,
        kind: 'program',
        state: 'missing',
    });
    const text = await runGspot(sandbox.path, ['doctor']);
    expect(text.stdout).toMatch(/^ {2}missing +node_modules\/\.bin\/link-checker +Install /mu);
    const output = await runGspot(sandbox.path, ['check', '--only', 'docs/dead-links', '--json']);
    const checked = { ...output, report: runReportSchema.parse(JSON.parse(output.stdout)) };
    expect(checked.code, checked.stdout + checked.stderr).toBe(2);
    expect(checked.report.checks).toMatchObject([{ check: 'docs/dead-links', status: 'missing' }]);
});
