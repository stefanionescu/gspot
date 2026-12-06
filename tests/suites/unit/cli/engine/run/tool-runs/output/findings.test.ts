import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { pathToFileURL } from 'node:url';
import { join, resolve } from 'node:path';
import { getTool } from '#cli/manifests/tools.ts';
import { stringify } from '@decimalturn/toml-patch';
import { openSession } from '#cli/engine/session.ts';
import { planChecks } from '#cli/engine/plan/checks.ts';
import type { SpawnResult } from '#cli/types/system.ts';
import { listChecksById } from '#cli/manifests/checks.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { getShippedCheck } from '#tests/setup/cli/manifests.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { REPOSITORY_ROOT } from '#tests/setup/runner/run-folder.ts';
import { runCommandCheck } from '#cli/engine/run/tool-runs/check.ts';
import { SWIFT_VALUE_SOURCE } from '#tests/config/setup/languages.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { buildCheckResult, parseCommandFindings } from '#cli/engine/run/tool-runs/output.ts';

import {
    BASE_CHECK,
    LOCATED_CHECK,
    BANNER_FINDING,
    LOCATED_FINDING,
    JSON_FILE_OUTPUT,
    FILE_LINE_PATTERN,
    REGEX_OUTPUT_CASES,
} from '#tests/config/engine/run.ts';

const FAKE_TOOL = [process.execPath, join(REPOSITORY_ROOT, 'tests/setup/programs/fakes/tool.ts')];

test.each([...REGEX_OUTPUT_CASES])('$title', async ({ check, result, expected }) => {
    await using sandbox = await testdir({ 'source.txt': 'source' });
    const planned = { check, tool: { name: 'tool', installers: {}, kind: 'program' as const } };
    expect(
        parseCommandFindings(
            planned,
            { stdout: '', stderr: '', end: 'exited', duration: 1, ...result },
            { cwd: sandbox.path, root: sandbox.path },
            {},
        ),
    ).toStrictEqual(expected);
});

test('the javascript crash pattern does not match a module error word inside a finding', async () => {
    const path = 'source.ts';
    await using sandbox = await testdir({ [path]: 'const message = "ERR_MODULE_NOT_FOUND";\n' });
    const planned = {
        check: getShippedCheck('javascript/eslint'),
        tool: getTool(readConfigurations().values(), 'eslint'),
    };
    const stdout = JSON.stringify([
        {
            filePath: join(sandbox.path, path),
            source: 'const message = "ERR_MODULE_NOT_FOUND"; // ConfigError:',
            messages: [{ ruleId: 'no-unused-vars', severity: 2, message: 'Unused message.', line: 1, column: 7 }],
        },
    ]);
    const result: SpawnResult = { code: 1, stdout, stderr: '', end: 'exited', duration: 1 };
    expect(parseCommandFindings(planned, result, { cwd: sandbox.path, root: sandbox.path }, {}).findings).toMatchObject(
        [{ file: path, rule: 'no-unused-vars', line: 1, column: 7 }],
    );
});

test('declared exit codes tell partial findings from a fatal {file} run', async () => {
    const source = 'input.txt';
    const located = `${source}:1: Located defect before exit`;
    const tables = stringify({
        command_check: [
            {
                id: 'project/exit-contract',
                command: [...FAKE_TOOL, '--line', located, '--exit', '1', '{file}'],
                paths: [source],
                stage: 'commit',
                exit_codes: [1],
                output: { format: 'regex', pattern: String.raw`^(?<file>.+):(?<line>\d+): (?<message>.+)$` },
            },
        ],
    });
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { rules: true, tables }),
        [source]: 'input\n',
    });
    const session = { ...(await openSession(sandbox.path)), generation: CHECK_GENERATION };
    const plans = planChecks(session, { stage: 'all', only: ['project/exit-contract'] });
    const planned = plans[0]!;
    planned.tool = { name: process.execPath, installers: {}, kind: 'program' };
    const finding = await runCommandCheck(session, planned);
    expect(finding.status).toBe('failed');
    expect(finding.findings).toStrictEqual([
        matchFields({ file: source, line: 1, message: 'Located defect before exit' }),
    ]);
    const fatal = await runCommandCheck(session, planned, {
        command: [...FAKE_TOOL, '--line', located, '--exit', '7', '{file}'],
    });
    expect(fatal.status).toBe('error');
    expect(fatal.findings).toStrictEqual([]);
    expect(fatal.note).toContain(located);
});

test('a run that exits nonzero only on file links that leave the root passes, and another failure stays an error', async () => {
    const link = pathToFileURL(resolve('/v0.1.0/README.md')).href;
    const report = [...FAKE_TOOL, '--line', 'Errors in guide.md', '--line'];
    const tables = stringify({
        command_check: [
            {
                id: 'project/links',
                command: [...report, `[ERROR] ${link} | File not found`, '--exit', '2', '{files}'],
                paths: ['guide.md'],
                stage: 'commit',
                output: {
                    format: 'grouped',
                    file_pattern: '^Errors in (?<file>.+)$',
                    pattern: String.raw`^\[(?<rule>[A-Z]+)\] (?<message>\S+ \| .*)$`,
                },
            },
        ],
    });
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { rules: true, tables }),
        'guide.md': '# Guide\n',
    });
    const session = { ...(await openSession(sandbox.path)), generation: CHECK_GENERATION };
    const planned = planChecks(session, { stage: 'all', only: ['project/links'] })[0]!;
    planned.tool = { name: process.execPath, installers: {}, kind: 'program' };
    const passed = await runCommandCheck(session, planned);
    expect(passed).toMatchObject({ status: 'passed', findings: [] });
    const crashed = await runCommandCheck(session, planned, {
        command: [...report, 'The config file cannot load', '--exit', '2', '{files}'],
    });
    expect(crashed.status).toBe('error');
});

test('per-file failures drop only the header lines the tool declares', async () => {
    const command = [...FAKE_TOOL, '--stderr', 'Banner: scanner 1\nNative input failed.\n', '--exit', '1', '{file}'];
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], {
            tables: stringify({
                command_check: [{ id: 'project/native', stage: 'commit', paths: ['source.txt'], command }],
            }),
        }),
        'source.txt': 'source\n',
    });

    const session = { ...(await openSession(sandbox.path)), generation: CHECK_GENERATION };
    const planned = planChecks(session, { stage: 'commit', only: ['project/native'] })[0]!;
    const unfiltered = await runCommandCheck(session, planned);
    expect(unfiltered.status).toBe('failed');
    expect(unfiltered.findings).toMatchObject([{ file: 'source.txt', message: 'Banner: scanner 1' }]);
    const filtered = await runCommandCheck(session, {
        ...planned,
        tool: { ...planned.tool!, finding_header_pattern: '^Banner:' },
    });
    expect(filtered.status).toBe('failed');
    expect(filtered.findings).toMatchObject([{ file: 'source.txt', message: 'Native input failed.' }]);
});

test('a finding in a folder outside the scope keeps its repository path when the check runs in the scope folder', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['swift'], { scopes: [{ path: 'app' }] }),
        'app/src/a.swift': SWIFT_VALUE_SOURCE,
        'lib/x.ts': 'export const value = 1;\n',
    });
    const session = { ...(await openSession(sandbox.path)), generation: CHECK_GENERATION };
    const planned = planChecks(session, { stage: 'commit', only: ['swift/swiftlint'] }).find(
        (check) => check.scope.path === 'app',
    )!;
    planned.tool = { name: process.execPath, installers: {}, kind: 'program' };
    planned.check = {
        ...planned.check,
        output: {
            ...LOCATED_CHECK.output,
            pattern: FILE_LINE_PATTERN,
        },
    };

    const checked = await runCommandCheck(session, planned, {
        command: [...FAKE_TOOL, '--line', '../lib/x.ts:1: outside', '--line', 'src/a.swift:2: inside'],
    });

    expect(checked.findings.map(({ file }) => file)).toStrictEqual(['lib/x.ts', 'app/src/a.swift']);
});

test.each([
    {
        name: 'a shipped check whose format names no file keeps a line of a passing run',
        planned: listChecksById(readConfigurations().values()).get('docker/compose')!,
        failed: false,
        findings: [BANNER_FINDING],
        status: 'failed',
        kept: [BANNER_FINDING],
    },
    {
        name: 'a command check whose format names no file drops a line of a passing run',
        planned: { check: BASE_CHECK },
        failed: false,
        findings: [BANNER_FINDING],
        status: 'passed',
        kept: [],
    },
    {
        name: 'a failed run keeps a line that names no file',
        planned: { check: BASE_CHECK },
        failed: true,
        findings: [BANNER_FINDING],
        status: 'failed',
        kept: [BANNER_FINDING],
    },
    {
        name: 'a passing run of a format that names files drops a line with neither a file nor a line number',
        planned: { check: { ...BASE_CHECK, output: JSON_FILE_OUTPUT } },
        failed: false,
        findings: [LOCATED_FINDING, BANNER_FINDING],
        status: 'failed',
        kept: [LOCATED_FINDING],
    },
])('$name', ({ planned, failed, findings, status, kept }) => {
    const result = buildCheckResult(planned, {
        base: { check: planned.check.id, scope: '', status: 'passed', fileCount: 1, duration: 0, findings: [] },
        state: { root: '/repo', cwd: '/repo', failed, findings: [...findings] },
        commandArguments: ['tool'],
        start: performance.now(),
    });
    expect(result.status).toBe(status);
    expect(result.findings).toStrictEqual(kept);
});
