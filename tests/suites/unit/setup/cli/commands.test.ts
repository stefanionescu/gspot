import { test, expect } from 'bun:test';
import { options } from '#cli/system/terminal.ts';
import { listReportedChecks } from '#tests/setup/cli/samples.ts';
import { createSandbox } from '#tests/setup/sandboxes/create.ts';
import { BASH_SANDBOX } from '#tests/config/configurations/shared.ts';
import { runGspot, parsePassingReport } from '#tests/setup/cli/commands.ts';
import { UNUSED_FUNCTION_SAMPLE } from '#tests/config/configurations/language/bash.ts';

test('a JSON command restores the previous output options', async () => {
    const previous = { ...options };
    const commandArguments = previous.isJson ? ['--version'] : ['--version', '--json'];
    const result = await runGspot(process.cwd(), commandArguments);
    expect(result.code).toBe(0);
    expect(options).toStrictEqual(previous);
    expect(options.notes).toBe(previous.notes);
});

test('a passing report must include a check result', async () => {
    await using sandbox = await createSandbox(BASH_SANDBOX);
    const { report } = await listReportedChecks(sandbox, UNUSED_FUNCTION_SAMPLE);
    const stdout = JSON.stringify({ ...report, checks: [], failed: [], exitCode: 0 });
    expect(() => parsePassingReport({ code: 0, stdout, stderr: '' })).toThrow('Expected only passing checks');
});
