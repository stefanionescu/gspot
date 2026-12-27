import { join } from 'node:path';
import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { FIX_ROUNDS } from '#cli/config/engine.ts';
import { stringify } from '@decimalturn/toml-patch';
import { runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { FAKE_TOOL, SEARCH_COMMAND, REPLACE_COMMAND } from '#tests/setup/system/programs.ts';

test('a later pass formats what a fix after the formatter wrote', async () => {
    const tables = stringify({
        command_check: [
            {
                id: 'project/format',
                stage: 'commit',
                paths: ['*.txt'],
                command: [...SEARCH_COMMAND, '--text', '  ', '--', '{files}'],
                fix: [...REPLACE_COMMAND, '  ', ' ', '{files}'],
            },
            {
                id: 'project/codemod',
                stage: 'commit',
                paths: ['*.txt'],
                command: [...SEARCH_COMMAND, '--text', 'var', '--', '{files}'],
                fix: [...REPLACE_COMMAND, 'var', 'let ', '{files}'],
            },
        ],
    });
    await using sandbox = await createGitSandbox({
        'source.txt': 'var x\n',
        'gspot.toml': buildSandboxSettings([], { rules: true, tables }),
    });

    const result = await runSandboxChecks(sandbox.path, {
        stage: 'commit',
        fix: true,
        only: ['project/format', 'project/codemod'],
    });
    expect(result.report.exitCode, JSON.stringify(result.report.checks)).toBe(0);
    expect(result.fixes?.results).toMatchObject([
        { check: 'project/format', status: 'changed', changed: ['source.txt'] },
        { check: 'project/codemod', status: 'changed', changed: ['source.txt'] },
    ]);
    expect(await readFile(join(sandbox.path, 'source.txt'), 'utf8')).toBe('let x\n');
    const again = await runSandboxChecks(sandbox.path, {
        stage: 'commit',
        fix: true,
        only: ['project/format', 'project/codemod'],
    });
    expect(again.report.exitCode).toBe(0);
    expect(again.fixes?.changed).toStrictEqual([]);
    expect(again.fixes?.results.map(({ status }) => status)).toStrictEqual(['unchanged', 'unchanged']);
});

test('a fixer that fails midway leaves the later fixers to run in order and keep their edits', async () => {
    await using log = await testdir();
    const trace = join(log.path, 'order.log');
    const checks = ['first', 'second', 'third'].map((name, index) => {
        return {
            id: `sandbox/${name}`,
            command: FAKE_TOOL,
            fix: [
                ...FAKE_TOOL,
                '--append',
                `${trace}=${name}\n`,
                '--write',
                `${name}.txt=fixed\n`,
                '--exit',
                index === 0 ? '3' : '0',
            ],
            paths: [`${name}.txt`],
            stage: 'commit',
        };
    });
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { rules: true, tables: stringify({ command_check: checks }) }),
        'first.txt': 'original\n',
        'second.txt': 'original\n',
        'third.txt': 'original\n',
    });

    const only = ['sandbox/first', 'sandbox/second', 'sandbox/third'];
    const result = await runSandboxChecks(sandbox.path, { fix: true, only });
    expect(result.fixes?.results.map(({ status }) => status)).toStrictEqual(['failed', 'changed', 'changed']);
    expect(await readFile(trace, 'utf8')).toBe('first\nsecond\nthird\n');
    expect(result.fixes?.changed).toStrictEqual(['second.txt', 'third.txt']);
    expect(await readFile(join(sandbox.path, 'first.txt'), 'utf8')).toBe('original\n');
    for (const name of ['second', 'third'])
        expect(await readFile(join(sandbox.path, `${name}.txt`), 'utf8')).toBe('fixed\n');
});

test('opposing fixers name both checks and keep the original after the last round', async () => {
    await using log = await testdir();
    const trace = join(log.path, 'rounds.log');
    const checks = ['forward', 'backward'].map((text) => ({
        id: `sandbox/${text}`,
        command: FAKE_TOOL,
        fix: [...FAKE_TOOL, '--write', `source.txt=${text}`, '--append', `${trace}=${text}\n`],
        paths: ['source.txt'],
        stage: 'commit',
    }));
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { rules: true, tables: stringify({ command_check: checks }) }),
        'source.txt': 'original',
    });

    const result = await runSandboxChecks(sandbox.path, { fix: true, only: ['sandbox/forward', 'sandbox/backward'] });
    expect(result.report.exitCode).toBe(2);
    expect(result.fixes?.changed).toStrictEqual([]);
    expect(result.fixes?.results).toMatchObject([
        { status: 'failed', changed: [] },
        { status: 'failed', changed: [] },
    ]);
    for (const fix of result.fixes!.results) {
        if (fix.status !== 'failed') throw new Error('Expected a failed fixer');
        expect(fix.note).toContain('sandbox/forward');
        expect(fix.note).toContain('sandbox/backward');
        expect(fix.note).toContain('source.txt');
    }
    expect(await readFile(join(sandbox.path, 'source.txt'), 'utf8')).toBe('original');
    // The first round runs both fixers, and each later round runs the one whose file the other changed.
    const runs = await readFile(trace, 'utf8');
    expect(runs.trimEnd().split('\n')).toHaveLength(FIX_ROUNDS + 1);
});
