import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { test, spyOn, expect } from 'bun:test';
import { CheckStop } from '#cli/system/errors.ts';
import { testdir, createFileTree } from 'testdirs';
import { stringify } from '@decimalturn/toml-patch';
import * as mise from '#cli/tools/programs/mise.ts';
import { openSession } from '#cli/engine/session.ts';
import { compareText } from '#cli/system/text/order.ts';
import { runCheckPlan } from '#cli/engine/run/checks.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { formatUnexpectedError } from '#cli/system/terminal.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { writeSandboxFiles } from '#tests/setup/cli/generated-files.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { waitForExit, waitForFile } from '#tests/setup/system/processes.ts';
import { FAKE_TOOL, SEARCH_COMMAND, readCallRecords } from '#tests/setup/system/programs.ts';

test('an aborted run stops its command and reports cancellation on every system', async () => {
    await using sandbox = await createGitSandbox({});
    const marker = join(sandbox.path, 'command-ready');
    const command = [...FAKE_TOOL, '--mark', marker, '--wait'];
    await createFileTree(sandbox.path, {
        'gspot.toml': buildSandboxSettings([], {
            tables: stringify({
                command_check: [{ id: 'project/cancel', stage: 'commit', paths: ['source.txt'], command }],
            }),
        }),
        'source.txt': 'Input.\n',
    });
    const controller = new AbortController();
    using session = await openSession(sandbox.path);
    session.cancelSignal = controller.signal;
    const running = runSandboxChecks(session, { only: ['project/cancel'] });
    expect(await waitForFile(marker)).toBe(true);
    controller.abort(143);
    const result = await running;
    expect(result.report.exitCode).toBe(2);
    expect(result.report.checks).toMatchObject([{ check: 'project/cancel', status: 'canceled' }]);
    await waitForExit(Number(await readFile(marker, 'utf8')));
});

test('a check whose code fails because the run was canceled reports the cancellation', async () => {
    await using sandbox = await createGitSandbox({});
    const marker = join(sandbox.path, 'build-ready');
    const command = [...FAKE_TOOL, '--mark', marker, '--wait'];
    await createFileTree(sandbox.path, {
        'gspot.toml': buildSandboxSettings(['site'], {
            level: 'all',
            tables: `[site]\nbuild_command = ${JSON.stringify(command)}\n`,
        }),
        'index.html': '<p>Ready.</p>\n',
    });
    const controller = new AbortController();
    using session = await openSession(sandbox.path);
    session.cancelSignal = controller.signal;
    const running = runSandboxChecks(session, { only: ['site/build'] });
    expect(await waitForFile(marker)).toBe(true);
    controller.abort(130);
    const result = await running;
    expect(result.report.checks).toMatchObject([{ check: 'site/build', status: 'canceled' }]);
    await waitForExit(Number(await readFile(marker, 'utf8')));
});

test('a run canceled during its tool lookups reports the check canceled', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['spelling']),
        'notes.md': 'Notes.\n',
    });
    await writeSandboxFiles(sandbox.path);
    const controller = new AbortController();
    using session = await openSession(sandbox.path);
    session.cancelSignal = controller.signal;
    using _binPaths = spyOn(mise, 'readToolBinPaths').mockImplementation(() => {
        controller.abort(130);
        return Promise.resolve({ paths: [] });
    });
    const result = await runSandboxChecks(session, { only: ['spelling/typos'] });
    expect(result.report.checks).toMatchObject([{ check: 'spelling/typos', status: 'canceled' }]);
});

test('a path ignore keeps the check and its fixer off those paths, and a run of only ignored paths is skipped', async () => {
    await using log = await testdir();
    const record = join(log.path, 'fixed.txt');
    const search = ['--text', 'corrected\n', '--match', 'differs', '--log', 'checked.txt', '--', '{files}'];
    const settings = buildSandboxSettings([], {
        tables: stringify({
            command_check: [
                {
                    id: 'project/quality',
                    command: [...SEARCH_COMMAND, ...search],
                    fix: [...FAKE_TOOL, '--record', record, '--text', 'corrected\n', '--', '{files}'],
                    paths: ['inputs/**'],
                    stage: 'commit',
                },
            ],
            ignore: [
                {
                    check: 'project/quality',
                    paths: ['inputs/skip*', '!inputs/skip-keep.txt'],
                    reason: 'The skipped input preserves the sample.',
                },
            ],
        }),
    });
    await using sandbox = await createGitSandbox({
        'gspot.toml': settings,
        'inputs/regular.txt': 'defect\n',
        'inputs/skip café.txt': 'defect\n',
        'inputs/skip-keep.txt': 'defect\n',
    });
    const options = { cwd: sandbox.path, only: ['project/quality'], fix: true };
    const corrected = await runSandboxChecks(sandbox.path, options);
    expect(corrected.report.exitCode).toBe(0);
    expect(corrected.report.checks[0]).toMatchObject({ status: 'passed', fileCount: 2, findings: [] });
    const checked = await readFile(join(sandbox.path, 'checked.txt'), 'utf8');
    const fixed = await readFile(record, 'utf8');
    const fixedCalls = await readCallRecords(record);
    expect(fixedCalls).toHaveLength(1);
    for (const path of ['regular.txt', 'skip-keep.txt'])
        expect(await readFile(join(sandbox.path, 'inputs', path), 'utf8')).toBe('corrected\n');
    expect(await readFile(join(sandbox.path, 'inputs', 'skip café.txt'), 'utf8')).toBe('defect\n');
    const fileLists = [
        ...checked
            .trim()
            .split('\n')
            .map((line) => JSON.parse(line) as string[]),
        ...fixedCalls.map((call) => call.arguments),
    ];
    for (const files of fileLists)
        expect(files.toSorted(compareText)).toStrictEqual(['inputs/regular.txt', 'inputs/skip-keep.txt']);
    const paths = ['inputs/skip café.txt'];
    const skipped = await runSandboxChecks(sandbox.path, { ...options, paths, pathArguments: paths });
    expect(skipped.report.exitCode).toBe(0);
    expect(skipped.report.checks[0]).toMatchObject({ status: 'skipped', cause: 'ignore', findings: [] });
    expect(await readFile(join(sandbox.path, 'checked.txt'), 'utf8')).toBe(checked);
    expect(await readFile(record, 'utf8')).toBe(fixed);
});

test('a path ignore covers its own paths, not the scopes below or beside it', async () => {
    const settings = buildSandboxSettings(['bash'], {
        tables: stringify({
            ignore: [
                {
                    check: 'bash/safety',
                    rule: 'recursive-remove',
                    paths: ['root.sh'],
                    reason: 'The root script owns process cleanup.',
                },
                {
                    check: 'bash/safety',
                    rule: 'recursive-remove',
                    paths: ['app/cleanup.sh'],
                    reason: 'The application script owns process cleanup.',
                },
            ],
        }),
        scopes: [{ path: 'app' }, { path: 'app/child' }, { path: 'sibling' }],
    });
    const source = '#!/usr/bin/env bash\nrm -rf "$target"\n';
    await using sandbox = await createGitSandbox({
        'gspot.toml': settings,
        'root.sh': source,
        'app/cleanup.sh': source,
        'app/child/cleanup.sh': source,
        'sibling/cleanup.sh': source,
    });
    const { report } = await runSandboxChecks(sandbox.path, { only: ['bash/safety'] });
    expect(report.checks).toMatchObject([
        { check: 'bash/safety', scope: '', status: 'passed', findings: [] },
        { check: 'bash/safety', scope: 'app', status: 'passed', findings: [] },
        {
            check: 'bash/safety',
            scope: 'app/child',
            status: 'failed',
            findings: [{ file: 'app/child/cleanup.sh', rule: 'recursive-remove' }],
        },
        {
            check: 'bash/safety',
            scope: 'sibling',
            status: 'failed',
            findings: [{ file: 'sibling/cleanup.sh', rule: 'recursive-remove' }],
        },
    ]);
});

test.each([
    { name: 'no file', pattern: '^(?<message>.+)$', line: 'oops' },
    { name: 'a folder', pattern: '^(?<file>[^:]+):(?<message>.+)$', line: 'sub:oops' },
])(
    'a fixable finding without a file gives no fix command and does not abort the run: $name',
    async ({ pattern, line }) => {
        const check = {
            id: 'project/quality',
            command: [...FAKE_TOOL, '--line', line, '--exit', '1'],
            fix: FAKE_TOOL,
            paths: ['sub/**'],
            runs: 'once',
            exit_codes: [1],
            output: { format: 'regex', pattern, fixable: '.' },
            stage: 'commit',
        };
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings([], { tables: stringify({ command_check: [check] }) }),
            'sub/source.txt': 'text\n',
        });
        const result = await runSandboxChecks(sandbox.path, { only: ['project/quality'] });
        expect(result.report.checks).toMatchObject([{ check: 'project/quality', status: 'failed' }]);
        expect(result.report.checks[0]).not.toHaveProperty('fixCommand');
    },
);

test('the fix command of a file that starts with a dash names it as ./-f.txt', async () => {
    const check = {
        id: 'project/quality',
        command: [...FAKE_TOOL, '--line=-f.txt:oops', '--exit', '1'],
        fix: FAKE_TOOL,
        paths: ['*.txt'],
        runs: 'once',
        exit_codes: [1],
        output: { format: 'regex', pattern: '^(?<file>[^:]+):(?<message>.+)$', fixable: '.' },
        stage: 'commit',
    };
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { tables: stringify({ command_check: [check] }) }),
        '-f.txt': 'text\n',
    });
    const paths = ['-f.txt'];
    const options = { only: ['project/quality'], cwd: sandbox.path, paths, pathArguments: paths };
    const result = await runSandboxChecks(sandbox.path, options);
    expect(result.report.checks[0]?.fixCommand).toEndWith(' ./-f.txt');
});

test('a check with malformed JSON reports an error, and the other checks keep their results', async () => {
    const reporter = [...FAKE_TOOL, '--stdout', 'source.txt\n', '--exit', '1'];
    const checks = ['broken', 'kept'].map((name) => ({
        id: `sandbox/${name}`,
        command: reporter,
        paths: ['source.txt'],
        stage: 'commit',
        output: name === 'broken' ? { format: 'json' } : { format: 'regex', pattern: '(?<message>.+)' },
    }));
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { tables: stringify({ command_check: checks }) }),
        'source.txt': 'input\n',
    });

    const result = await runSandboxChecks(sandbox.path, { only: ['sandbox/broken', 'sandbox/kept'] });
    expect(result.report.checks).toMatchObject([
        { check: 'sandbox/broken', status: 'error', note: expect.stringContaining('source.txt') as string },
        { check: 'sandbox/kept', status: 'failed', findings: [{ message: 'source.txt' }] },
    ]);
});

test('a check that fails inside gspot reports the internal error note, and its stack only under verbose', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([]),
        'source.txt': 'Input.\n',
    });
    const note = formatUnexpectedError('repository/encoding');
    const failingCode = {
        check: () => {
            throw new TypeError('Private failure stack');
        },
    };
    const options = { generation: CHECK_GENERATION, only: ['repository/encoding'], selectCheckCode: () => failingCode };
    using conciseSession = await openSession(sandbox.path);
    const concise = await runCheckPlan(conciseSession, options);
    expect(concise.report.checks.map(({ status, note: text, stack }) => ({ status, note: text, stack }))).toStrictEqual(
        [{ status: 'error', note, stack: undefined }],
    );
    using verboseSession = await openSession(sandbox.path);
    const verbose = await runCheckPlan(verboseSession, { ...options, verbose: true });
    expect(verbose.report.checks).toMatchObject([
        { status: 'error', note, stack: expect.stringContaining('TypeError: Private failure stack') as string },
    ]);
});

test.each([
    { name: 'no cause', options: undefined, cause: 'condition' },
    { name: 'the cause replaced', options: { skipCause: 'replaced' as const }, cause: 'replaced' },
])(
    'a check that stops as skipped reports the skip cause it gives, condition by default: $name',
    async ({ options, cause }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings([]),
            'source.txt': 'Input.\n',
        });
        using session = await openSession(sandbox.path);
        const { report } = await runCheckPlan(session, {
            generation: CHECK_GENERATION,
            only: ['repository/encoding'],
            selectCheckCode: () => ({
                check: () => {
                    throw new CheckStop('skipped', 'No input.', options);
                },
            }),
        });
        expect(report.checks.map(({ status, cause: reported }) => ({ status, cause: reported }))).toStrictEqual([
            { status: 'skipped', cause },
        ]);
    },
);
