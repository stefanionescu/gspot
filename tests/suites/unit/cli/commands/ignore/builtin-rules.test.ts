import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { parse } from '@decimalturn/toml-patch';
import type { TomlTable } from '#cli/types/settings.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { isWindows } from '#tests/setup/system/platform.ts';
import { PURGE_FUNCTIONS } from '#tests/config/engine/results.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { executableLayout } from '#cli/system/processes/programs.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { TWO_BUCKETS } from '#tests/config/configurations/platform/supabase.ts';
import { runGspot, assertRefusalWithoutWrites } from '#tests/setup/cli/commands.ts';
import { ORDER_KEYS } from '#tests/config/configurations/database/postgres/migrations.ts';

test('gspot ignore takes a Ruff rule prefix that a rule of the installed Ruff starts with', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['python']),
        'main.py': 'VALUE = 1\n',
        [`.gspot/.venv/${executableLayout.environmentFolder}/ruff${isWindows ? '.exe' : ''}`]: '',
    });
    using _ruff = fakeCommands('ruff').mockResolvedValue({
        code: 0,
        stdout: JSON.stringify([{ code: 'D100' }, { code: 'F401' }]),
        stderr: '',
        end: 'exited',
        duration: 1,
    });
    const ignored = await runGspot(sandbox.path, ['ignore', 'python/ruff', '--rule', 'D', '--reason', 'Legacy docs.']);
    expect(ignored.code, ignored.stdout + ignored.stderr).toBe(0);
    expect(readFileSync(join(sandbox.path, 'gspot.toml'), 'utf8')).toContain('rule = "D"');
});

test('gspot ignore refuses a Ruff rule prefix that no rule of the installed Ruff starts with', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['python']),
        'main.py': 'VALUE = 1\n',
        [`.gspot/.venv/${executableLayout.environmentFolder}/ruff${isWindows ? '.exe' : ''}`]: '',
    });
    using ruff = fakeCommands('ruff').mockResolvedValue({
        code: 0,
        stdout: JSON.stringify([{ code: 'D100' }, { code: 'F401' }]),
        stderr: '',
        end: 'exited',
        duration: 1,
    });
    await assertRefusalWithoutWrites(
        sandbox.path,
        ['ignore', 'python/ruff', '--rule', 'TYPO', '--reason', 'Legacy docs.'],
        'arguments',
    );
    expect(ruff.mock.calls.map(([command]) => command.slice(1).join(' '))).toStrictEqual([
        'rule --all --output-format json',
    ]);
});

test('gspot ignore takes a documented rule of a built-in check that reports several rules', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['naming']) });
    const ignored = await runGspot(sandbox.path, [
        'ignore',
        'naming/identifiers',
        '--rule',
        'banned-word',
        '--reason',
        'The vendored client keeps its upstream names.',
    ]);
    expect(ignored.code, ignored.stdout + ignored.stderr).toBe(0);
    const written = parse(readFileSync(join(sandbox.path, 'gspot.toml'), 'utf8')) as TomlTable;
    expect(written['ignore']).toStrictEqual([
        {
            check: 'naming/identifiers',
            rule: 'banned-word',
            reason: 'The vendored client keeps its upstream names.',
        },
    ]);
});

test('a documented YAML exception suppresses only its rule and path', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['yaml']),
        'stream.yml': 'first: yes\n---\nsecond: true\n',
        'other.yml': 'first: true\n---\nsecond: false\n',
    });
    const ignored = await runGspot(sandbox.path, [
        'ignore',
        'yaml/syntax',
        '--rule',
        'documents',
        '--paths',
        'stream.yml',
        '--reason',
        'The consumer requires a stream.',
    ]);
    expect(ignored.code, ignored.stdout + ignored.stderr).toBe(0);
    const result = await runGspot(sandbox.path, ['check', '--only', 'yaml/syntax', '--json']);
    const checked = { ...result, report: runReportSchema.parse(JSON.parse(result.stdout)) };
    expect(checked.code, checked.stderr).toBe(1);
    const findings = checked.report.checks.flatMap(({ findings }) =>
        findings.map(({ file, rule }) => ({ file, rule })),
    );
    expect(findings).toContainEqual({ file: 'stream.yml', rule: 'truthy' });
    expect(findings).toContainEqual({ file: 'other.yml', rule: 'documents' });
    expect(findings).not.toContainEqual({ file: 'stream.yml', rule: 'documents' });
});

test.each([
    {
        configuration: 'supabase',
        check: 'supabase/storage-policies',
        rule: TWO_BUCKETS.findings[1].fingerprint,
        files: { 'supabase/config.toml': TWO_BUCKETS.config },
        remaining: [TWO_BUCKETS.findings[0].fingerprint],
    },
    {
        configuration: 'postgres',
        check: 'postgres/foreign-key-indexes',
        rule: ORDER_KEYS.findings[1].fingerprint,
        files: { 'migrations/1_orders.sql': ORDER_KEYS.sql },
        remaining: [ORDER_KEYS.findings[0].fingerprint],
    },
    {
        configuration: 'postgres',
        check: 'postgres/foreign-key-indexes',
        rule: 'foreign-key-index',
        files: { 'migrations/1_orders.sql': ORDER_KEYS.sql },
        remaining: [],
    },
    {
        configuration: 'postgres',
        check: 'postgres/dynamic-sql',
        rule: PURGE_FUNCTIONS.fingerprints[1],
        files: PURGE_FUNCTIONS.files,
        remaining: [PURGE_FUNCTIONS.fingerprints[0]],
    },
])(
    'gspot ignore $check --rule $rule hides its findings, and the check reports $remaining',
    async ({ configuration, check, rule, files, remaining }) => {
        await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([configuration]), ...files });
        const ignored = await runGspot(sandbox.path, [
            'ignore',
            check,
            '--rule',
            rule,
            '--reason',
            'The owner accepts it.',
        ]);
        expect(ignored.code, ignored.stdout + ignored.stderr).toBe(0);
        const result = await runGspot(sandbox.path, ['check', '--only', check, '--json']);
        const checked = { ...result, report: runReportSchema.parse(JSON.parse(result.stdout)) };
        const fingerprints = checked.report.checks.flatMap(({ findings }) =>
            findings.map(({ fingerprint }) => fingerprint),
        );
        expect(fingerprints).toStrictEqual([...remaining]);
    },
);

test('gspot ignore refuses a value that is neither a rule nor a fingerprint of a check with fingerprints', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['postgres']) });
    const failure = await assertRefusalWithoutWrites(
        sandbox.path,
        ['ignore', 'postgres/foreign-key-indexes', '--rule', 'orders.orders', '--reason', 'The owner accepts it.'],
        'arguments',
    );
    expect(failure.message).toContain('does not know rule orders.orders of postgres/foreign-key-indexes');
});

test('gspot ignore refuses a value that is no rule of a check without fingerprints', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['naming']) });
    const failure = await assertRefusalWithoutWrites(
        sandbox.path,
        ['ignore', 'naming/identifiers', '--rule', 'storage.buckets.shows', '--reason', 'The owner accepts it.'],
        'arguments',
    );
    expect(failure.message).toContain('does not know rule storage.buckets.shows of naming/identifiers');
});
