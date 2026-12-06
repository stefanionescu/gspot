import { test, expect, afterEach } from 'bun:test';
import { stringify } from '@decimalturn/toml-patch';
import { openSession } from '#cli/engine/session.ts';
import type { CheckStop } from '#cli/system/errors.ts';
import { planChecks } from '#cli/engine/plan/checks.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { limitProcess } from '#cli/engine/run/tool-runs/pool.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { buildCommandLines, splitFileArguments } from '#cli/engine/run/tool-runs/batches.ts';
import { UNIX_COMMAND_LIMIT, WINDOWS_COMMAND_LIMIT, WINDOWS_PROCESS_LIMIT } from '#cli/config/engine.ts';

// The test files share the process pool in one Bun process, so the pool gets its first size back after each test.
const PROCESS_LIMIT = limitProcess.concurrency;

afterEach(() => {
    limitProcess.concurrency = PROCESS_LIMIT;
});

test('Windows batches leave room for quoted paths and the absolute executable path', () => {
    const files = Array.from({ length: 5000 }, (_, index) => `docs/café folder (draft)/page-${String(index)}.md`);
    const fixed = [
        'C:/workspace with spaces/node_modules/.bin/markdownlint.cmd',
        '--config',
        'C:/workspace with spaces/.gspot/markdown.json',
    ];
    const batches = splitFileArguments(files, fixed, 'win32');
    expect(batches.flat()).toStrictEqual(files);
    for (const batch of batches) {
        const command = [...fixed, ...batch].map((argument) => `"${argument}"`).join(' ');
        expect(command.length).toBeLessThanOrEqual(WINDOWS_COMMAND_LIMIT);
    }
});

test('a Windows program that is no batch file gets the CreateProcess limit', () => {
    const files = Array.from({ length: 5000 }, (_, index) => `docs/café folder (draft)/page-${String(index)}.md`);
    const fixed = ['C:/node/node.exe', 'C:/workspace/.gspot/node_modules/markdownlint/bin.js'];
    const batches = splitFileArguments(files, fixed, 'win32');
    expect(batches.flat()).toStrictEqual(files);
    for (const batch of batches) {
        const command = [...fixed, ...batch].map((argument) => `"${argument}"`).join(' ');
        expect(command.length).toBeLessThanOrEqual(WINDOWS_PROCESS_LIMIT);
    }
    expect(batches[0]!.join(' ').length).toBeGreaterThan(WINDOWS_COMMAND_LIMIT);
});

test('a long Unicode list splits under the byte limit in order, and a path or tool arguments that cannot fit are refused', () => {
    const files = Array.from({ length: 5000 }, (_, index) => `資料/結果-${String(index)}.txt`);
    const fixed = ['tool', '--data', 'x'.repeat(UNIX_COMMAND_LIMIT / 2)];
    const batches = splitFileArguments(files, fixed, 'linux');
    expect(batches.flat()).toStrictEqual(files);
    for (const batch of batches)
        expect(Buffer.byteLength([...fixed, ...batch].join(' '))).toBeLessThanOrEqual(UNIX_COMMAND_LIMIT);
    const refusal = matchFields<CheckStop>({ name: 'CheckStop', status: 'error' });
    expect(() => splitFileArguments(['x'.repeat(UNIX_COMMAND_LIMIT + 1)], ['tool'], 'linux')).toThrow(refusal);
    expect(() => splitFileArguments([], ['x'.repeat(UNIX_COMMAND_LIMIT + 1)], 'linux')).toThrow(refusal);
});

test.skipIf(process.platform === 'win32')(
    'a batch leaves room for {processes} at the size of the pool, which ten or more files give',
    async () => {
        const command = ['tool', '--processes', '{processes}', '{files}'];
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings([], {
                tables: stringify({
                    command_check: [{ id: 'sandbox/processes', command, paths: ['*.txt'], stage: 'commit' }],
                }),
            }),
            'a.txt': '',
        });
        const session = { ...(await openSession(sandbox.path)), generation: CHECK_GENERATION };
        limitProcess.concurrency = 12;
        const planned = planChecks(session, { stage: 'all', only: ['sandbox/processes'] })[0]!;
        // Each argument takes its bytes and one separator. With one character after --processes, these twelve files
        // fill the command line to its limit, so the two characters of 12 need a second batch.
        const small = Array.from({ length: 11 }, (_, index) => `f${String(index).padStart(7, '0')}`);
        const filled = ['tool', '--processes', '1', ...small].join(' ').length + 1;
        const files = ['b'.repeat(UNIX_COMMAND_LIMIT - filled - 1), ...small];
        const lines = buildCommandLines(planned, {
            session,
            command,
            substitutions: { files, scopePath: '', root: sandbox.path },
        });
        expect(lines.flatMap(({ commandArguments }) => commandArguments.slice(command.length - 1))).toStrictEqual(
            files,
        );
        for (const { commandArguments } of lines)
            expect(
                commandArguments.reduce((size, argument) => size + Buffer.byteLength(argument) + 1, 0),
            ).toBeLessThanOrEqual(UNIX_COMMAND_LIMIT);
    },
);
