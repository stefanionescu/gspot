import { test, expect } from 'bun:test';
import { stringify } from '@decimalturn/toml-patch';
import { CLI_BIN } from '#tests/setup/cli/commands.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { FAKE_TOOL } from '#tests/setup/system/programs.ts';
import { JSON_FILE_OUTPUT } from '#tests/config/engine/run.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

for (const placeholder of ['{file}', '{files}']) {
    const commandFile = placeholder === '{file}' ? 'input.sql' : '';
    test.each([
        {
            name: 'a parsed finding',
            message: 'Unexpected value',
            text: '[{"file":"input.sql","message":"Unexpected value"}]',
            code: 1,
            exit: 1,
            output: JSON_FILE_OUTPUT,
        },
        { name: 'an empty list', text: '[]', code: 1, exit: 1, output: JSON_FILE_OUTPUT },
        { name: 'a missing JSON report', text: '', code: 1, exit: 2, output: JSON_FILE_OUTPUT, note: 'JSON' },
        { name: 'an invalid JSON report', text: '{', code: 1, exit: 2, output: JSON_FILE_OUTPUT, note: 'JSON' },
        { name: 'no text', text: '', code: 1, exit: 1, output: undefined },
        { name: 'no findings', text: '[]', code: 0, exit: 0, output: JSON_FILE_OUTPUT },
        { name: 'a tool error', text: '[]', code: 2, exit: 2, output: JSON_FILE_OUTPUT, note: 'exit 2' },
        { name: 'no parser', text: '', code: 1, exit: 1, output: { format: 'none' } },
    ])(
        `a custom check with ${placeholder} reads $name and exit $code`,
        async ({ text, code, exit, output, note, message }) => {
            const id = 'project/verify';
            const command = [...FAKE_TOOL, '--stdout', text, '--exit', String(code), placeholder];
            const check = {
                id,
                command,
                stage: 'commit',
                paths: ['*.sql'],
                exit_codes: [1],
                ...(output !== undefined && { output }),
            };
            await using sandbox = await createGitSandbox({
                'gspot.toml': buildSandboxSettings([], { tables: stringify({ command_check: [check] }) }),
                'input.sql': 'SELECT 1;\n',
            });
            const result = await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', id, '--json'], {
                cwd: sandbox.path,
                env: { ...GSPOT_ENVIRONMENT },
            });
            expect(result.code, result.stdout + result.stderr).toBe(exit);
            const report = runReportSchema.parse(JSON.parse(result.stdout));
            expect(report.exitCode).toBe(exit);
            const base = { check: id, scope: '', fileCount: 1 };
            if (exit === 0) expect(report.checks).toMatchObject([{ ...base, status: 'passed', findings: [] }]);
            else if (exit === 2) {
                expect(report.checks).toMatchObject([{ ...base, status: 'error', findings: [] }]);
                expect(report.checks[0]!.note).toContain(note);
            } else {
                const file = message === undefined ? commandFile : 'input.sql';
                expect(report.checks).toMatchObject([{ ...base, status: 'failed', findings: [{ file }] }]);
                const finding = report.checks[0]!.findings[0]!;
                expect(finding.line).toBeUndefined();
                if (message === undefined) {
                    expect(finding.message).toContain(id);
                    expect(finding.message).toContain('exit 1');
                    if (placeholder === '{files}') expect(finding.message).toContain('input.sql');
                } else {
                    expect(finding.message).toBe(message);
                }
            }
        },
    );
}
