import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { stringify } from '@decimalturn/toml-patch';
import { openSession } from '#cli/engine/session.ts';
import type { CheckResult } from '#cli/types/engine.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { REPOSITORY_ROOT } from '#tests/setup/runner/run-folder.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { mergeCheckResults, keepListedFindings, restoreCommandPaths } from '#cli/engine/results.ts';

test('a result from a copy names repository paths in its command and its note', () => {
    const base: CheckResult = {
        check: 'typescript/tsc',
        scope: '',
        status: 'error',
        fileCount: 0,
        duration: 0,
        findings: [],
    };
    const restored = restoreCommandPaths(
        { ...base, command: ['/copy/bin/tsc', '/copy/tsconfig.json'], note: 'Stopped at /copy/a.ts and /copy/b.ts.' },
        '/copy',
        '/repository',
    );
    expect(restored).toStrictEqual({
        ...base,
        command: ['/repository/bin/tsc', '/repository/tsconfig.json'],
        note: 'Stopped at /repository/a.ts and /repository/b.ts.',
    });
    expect(restoreCommandPaths(base, '/copy', '/repository')).toStrictEqual(base);
});

test('merged runs that overlap report the wall time from the first start to the last end', () => {
    const base = {
        check: 'commits/commitlint-pushed',
        scope: '',
        status: 'passed',
        fileCount: 0,
        duration: 0,
        findings: [],
    } as const;
    const first = { ...base, duration: 1000, span: { start: 100, end: 1100 } };
    const second = { ...base, duration: 1500, span: { start: 300, end: 1800 } };
    const merged = mergeCheckResults(mergeCheckResults(base, first), second);
    expect(merged.duration).toBe(1700);
    expect(merged.span).toStrictEqual({ start: 100, end: 1800 });
});

test('a finding keeps a name that Git lists, and a decomposed name that Git does not list takes its composed form', async () => {
    const [paired, alone] = ['café.md', 'naïve.txt'];
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['secrets']),
        [paired]: 'notes\n',
        [alone]: 'notes\n',
    });
    const opened = { ...(await openSession(sandbox.path)), generation: CHECK_GENERATION };
    const tracked = opened.repository.files.find(({ path }) => path === paired)!;
    // Linux lets Git track two names that differ only in Unicode form, which macOS keeps as one file.
    const files = [{ ...tracked, path: paired.normalize('NFD') }, ...opened.repository.files];
    const paths = new Set(files.map(({ path }) => path));
    const session = { ...opened, repository: { ...opened.repository, files, paths } };
    const names = [paired.normalize('NFD'), paired, alone.normalize('NFD')];
    const result: CheckResult = {
        check: 'secrets/gitleaks-staged',
        scope: '',
        status: 'failed',
        fileCount: names.length,
        duration: 0,
        findings: names.map((file) => ({ check: 'secrets/gitleaks-staged', file, message: '', fixable: false })),
    };
    expect(keepListedFindings(session, result).findings.map(({ file }) => file)).toStrictEqual([
        paired.normalize('NFD'),
        paired,
        alone,
    ]);
});

test('an ignore that names a fingerprint accepts that finding and not a sibling with the same rule and file', async () => {
    const findings = ['storage.buckets.shows', 'storage.buckets.avatars'].map((fingerprint) => ({
        file: 'supabase/config.toml',
        rule: 'bucket-policy',
        fingerprint,
        message: 'The bucket has no policy.',
    }));
    const check = {
        id: 'project/buckets',
        command: [
            process.execPath,
            join(REPOSITORY_ROOT, 'tests/setup/programs/fakes/tool.ts'),
            '--stdout',
            JSON.stringify(findings),
            '--exit',
            '1',
        ],
        paths: ['supabase/config.toml'],
        stage: 'commit',
        output: {
            format: 'json',
            fields: { file: 'file', rule: 'rule', message: 'message', fingerprint: 'fingerprint' },
        },
    };
    const ignore = [{ check: 'project/buckets', rule: 'storage.buckets.shows', reason: 'Posters are public.' }];
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { tables: stringify({ command_check: [check], ignore }) }),
        'supabase/config.toml': 'project_id = "app"\n',
    });
    const { report } = await runSandboxChecks(sandbox.path, { only: ['project/buckets'] });
    expect(report.checks.flatMap((result) => result.findings.map(({ fingerprint }) => fingerprint))).toStrictEqual([
        'storage.buckets.avatars',
    ]);
});
