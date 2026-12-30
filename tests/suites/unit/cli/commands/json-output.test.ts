import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { stringify } from '@decimalturn/toml-patch';
import { compareText } from '#cli/system/text/order.ts';
import { FAKE_TOOL } from '#tests/setup/system/programs.ts';
import { MERGE_CONFLICT } from '#tests/config/setup/sandboxes.ts';
import { JSON_FILE_OUTPUT } from '#tests/config/setup/programs.ts';
import { settingsEditOutputSchema } from '#tests/schemas/setup.ts';
import { commitAll, runGitStep } from '#tests/setup/system/git.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { REPORTING_CHECK, buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { runGspot, parseRunResult, parsePassingReport } from '#tests/setup/cli/commands.ts';

test.each([{ args: ['add', 'bash'] }, { args: ['set', 'limits.max_function_lines', '30'] }])(
    '$args.0 reports a change only on the first call',
    async ({ args }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['markdown'], { tables: '[limits]\nmax_function_lines = 20\n' }),
            'README.md': '# Example\n',
        });
        const changed = await runGspot(sandbox.path, [...args, '--json']);
        expect(changed.code, changed.stdout + changed.stderr).toBe(0);
        expect(settingsEditOutputSchema.parse(JSON.parse(changed.stdout)).changed).toBe(true);
        const unchanged = await runGspot(sandbox.path, [...args, '--json']);
        expect(unchanged.code, unchanged.stdout + unchanged.stderr).toBe(0);
        expect(settingsEditOutputSchema.parse(JSON.parse(unchanged.stdout))).toMatchObject({
            changed: false,
            written: [],
            updated: [],
            deleted: [],
            unchanged: [],
        });
    },
);

test('check --staged prints the same keys with nothing staged, with a staged file, and in a plain run', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([]),
        'README.md': '# Example\n',
    });
    commitAll(sandbox.path);
    const check = 'repository/conflict-markers';
    const args = ['check', '--only', check, '--json'];
    const empty = parseRunResult(await runGspot(sandbox.path, [...args, '--staged']));
    expect(empty.code).toBe(0);
    expect(empty.report).toMatchObject({ comparison: null, fixes: null, checks: [] });
    const readme = join(sandbox.path, 'README.md');
    await writeFile(readme, MERGE_CONFLICT);
    runGitStep(sandbox.path, ['add', 'README.md']);
    await writeFile(readme, '# Resolved\n');
    const staged = parseRunResult(await runGspot(sandbox.path, [...args, '--staged']));
    expect(staged.code).toBe(1);
    expect(staged.report.comparison?.content).toBe('index');
    expect(staged.report.checks).toMatchObject([
        {
            check,
            status: 'failed',
            findings: [1, 3, 5].map((line) => ({ file: 'README.md', line, rule: 'conflict-marker' })),
        },
    ]);
    const working = await runGspot(sandbox.path, args);
    expect(parsePassingReport(working).checks).toMatchObject([{ check, scope: '' }]);
    const keys = Object.keys(JSON.parse(empty.stdout) as object).toSorted(compareText);
    expect(Object.keys(JSON.parse(staged.stdout) as object).toSorted(compareText)).toStrictEqual(keys);
    expect(Object.keys(JSON.parse(working.stdout) as object).toSorted(compareText)).toStrictEqual(keys);
});

test.each([
    { kind: 'check', first: ['bash/shellcheck'], second: ['sandbox/own'], key: 'check' },
    { kind: 'setting', first: ['limits.max_file_lines'], second: ['format.quotes'], key: 'setting' },
    { kind: 'path', first: ['./README.md'], second: ['./image.png'], key: 'path' },
    { kind: 'lint-rule', first: ['yaml/syntax', 'documents'], second: ['bash/shellcheck', 'SC2086'], key: 'rule' },
])('explain reports the $kind with the same fields for $first and $second', async ({ kind, first, second, key }) => {
    const tables = stringify({ command_check: [{ ...REPORTING_CHECK, id: 'sandbox/own', paths: ['*'] }] });
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash', 'yaml'], { tables }),
        'README.md': '# Example\n',
        'image.png': '\0binary\n',
    });
    const keys = [];
    for (const args of [first, second]) {
        const result = await runGspot(sandbox.path, ['explain', ...args, '--json']);
        expect(result.code, result.stdout + result.stderr).toBe(0);
        const report = JSON.parse(result.stdout) as Record<string, unknown>;
        expect(report).toMatchObject({
            kind,
            subject: args.join(' ').replace(/^\.\//u, ''),
            [key]: args.at(-1)!.replace(/^\.\//u, ''),
        });
        keys.push(Object.keys(report).toSorted(compareText));
    }
    expect(keys[0]).toStrictEqual(keys[1]);
});

for (const placeholder of ['{file}', '{files}']) {
    const id = 'project/verify';
    const isBatch = placeholder === '{files}';
    const file = isBatch ? '' : 'input.sql';
    const subject = isBatch ? ' for input.sql' : '';
    const message = `${id} reported a problem${subject} (exit 1) without details.`;
    const failure = { code: 1, exit: 1, status: 'failed', findings: [{ file, message }] };
    const error = { code: 1, exit: 2, status: 'error', findings: [], output: JSON_FILE_OUTPUT };
    const pair = isBatch
        ? [
              {
                  file: '',
                  message:
                      'project/verify reported a problem for 2 files starting with input.sql (exit 1) without details.',
              },
          ]
        : [
              { file, message },
              { file: 'other.sql', message },
          ];
    test.each([
        {
            ...failure,
            name: 'a parsed finding',
            text: '[{"file":"input.sql","message":"Unexpected value"}]',
            output: JSON_FILE_OUTPUT,
            findings: [{ file: 'input.sql', message: 'Unexpected value' }],
        },
        { ...failure, name: 'an empty list', text: '[]', output: JSON_FILE_OUTPUT },
        { ...failure, name: 'no text', text: '', output: undefined },
        { ...failure, name: 'no parser', text: '', output: { format: 'none' } },
        {
            ...failure,
            name: 'two files',
            text: '',
            output: undefined,
            otherFiles: { 'other.sql': 'SELECT 2;\n' },
            findings: pair,
        },
        {
            ...error,
            name: 'a missing report',
            text: '',
            note: 'The command printed nothing in place of a JSON report.',
        },
        { ...error, name: 'an invalid report', text: '{', note: 'The output is not JSON. It starts with: {' },
        {
            ...error,
            name: 'a tool error',
            text: '[]',
            code: 2,
            note: expect.stringContaining('failed (exit 2)') as string,
        },
        { name: 'no findings', text: '[]', code: 0, exit: 0, output: JSON_FILE_OUTPUT, status: 'passed', findings: [] },
    ])(`a command check using ${placeholder} reports $status for $name and exit $code`, async (scenario) => {
        const { text, code, exit, output, status, findings } = scenario;
        const otherFiles = 'otherFiles' in scenario ? scenario.otherFiles : undefined;
        const note = 'note' in scenario ? scenario.note : undefined;
        const check = {
            id,
            command: [...FAKE_TOOL, '--stdout', text, '--exit', String(code), placeholder],
            stage: 'commit',
            paths: ['*.sql'],
            exit_codes: [1],
            ...(output !== undefined && { output }),
        };
        const tables = stringify({ command_check: [check] });
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings([], { tables }),
            'input.sql': 'SELECT 1;\n',
            ...otherFiles,
        });
        const result = parseRunResult(await runGspot(sandbox.path, ['check', '--only', id, '--json']));
        expect(result.code, result.stderr).toBe(exit);
        const fileCount = otherFiles === undefined ? 1 : 2;
        expect(result.report.checks).toMatchObject([{ check: id, scope: '', fileCount, status, findings }]);
        const [row] = result.report.checks;
        expect(row!.note).toEqual(note);
        expect(row!.findings.map((finding) => finding.line)).toStrictEqual(findings.map(() => undefined));
    });
}
