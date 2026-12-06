import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { FIX_ROUNDS } from '#cli/config/engine.ts';
import { stringify } from '@decimalturn/toml-patch';
import { runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { REPOSITORY_ROOT } from '#tests/setup/runner/run-folder.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test('a later pass formats what a fix after the formatter wrote', async () => {
    const search = [process.execPath, join(REPOSITORY_ROOT, 'tests/setup/programs/checks/search.ts')];
    const replacement = [process.execPath, join(REPOSITORY_ROOT, 'tests/setup/programs/checks/replacement.ts')];
    const tables = stringify({
        command_check: [
            {
                id: 'project/format',
                stage: 'commit',
                paths: ['*.txt'],
                command: [...search, '--text', '  ', '--', '{files}'],
                fix: [...replacement, '  ', ' ', '{files}'],
            },
            {
                id: 'project/codemod',
                stage: 'commit',
                paths: ['*.txt'],
                command: [...search, '--text', 'var', '--', '{files}'],
                fix: [...replacement, 'var', 'let ', '{files}'],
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
});

test('a fixer that fails midway leaves the later fixers to run in order and keep their edits', async () => {
    const checks = ['first', 'second', 'third'].map((name, index) => {
        return {
            id: `sandbox/${name}`,
            command: [process.execPath, join(REPOSITORY_ROOT, 'tests/setup/programs/fakes/tool.ts')],
            fix: [
                process.execPath,
                join(REPOSITORY_ROOT, 'tests/setup/programs/fakes/tool.ts'),
                '--append',
                `order.log=${name}\n`,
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
    expect(await readFile(join(sandbox.path, 'order.log'), 'utf8')).toBe('first\nsecond\nthird\n');
    for (const name of ['first', 'second', 'third'])
        expect(await readFile(join(sandbox.path, `${name}.txt`), 'utf8')).toBe('fixed\n');
});

test('fixers that undo each other stop after the last round', async () => {
    const checks = ['forward', 'backward'].map((text) => ({
        id: `sandbox/${text}`,
        command: [process.execPath, join(REPOSITORY_ROOT, 'tests/setup/programs/fakes/tool.ts')],
        fix: [
            process.execPath,
            join(REPOSITORY_ROOT, 'tests/setup/programs/fakes/tool.ts'),
            '--write',
            `source.txt=${text}`,
            '--append',
            `rounds.log=${text}\n`,
        ],
        paths: ['source.txt'],
        stage: 'commit',
    }));
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { rules: true, tables: stringify({ command_check: checks }) }),
        'source.txt': 'backward',
    });

    const result = await runSandboxChecks(sandbox.path, { fix: true, only: ['sandbox/forward', 'sandbox/backward'] });
    expect(result.report.exitCode).toBe(0);
    // The first round runs both fixers, and each later round runs the one whose file the other changed.
    const runs = await readFile(join(sandbox.path, 'rounds.log'), 'utf8');
    expect(runs.trimEnd().split('\n')).toHaveLength(FIX_ROUNDS + 1);
});
