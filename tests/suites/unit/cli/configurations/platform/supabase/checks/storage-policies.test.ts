import { test, expect } from 'bun:test';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { TWO_BUCKETS } from '#tests/config/setup/configurations.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { STORAGE_POLICIES, AVATARS_BUCKET_CONFIG } from '#tests/config/configurations/platform/supabase.ts';

test('supabase/storage-policies reports a syntax finding for malformed TOML', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['supabase'], { scopes: [{ path: 'apps/api' }] }),
        'apps/api/supabase/config.toml': '[broken',
    });
    expect(await runSandboxCheck(sandbox.path, 'supabase/storage-policies', { scope: 'apps/api' })).toStrictEqual([
        expect.objectContaining({ file: 'apps/api/supabase/config.toml', line: 1, rule: 'syntax' }),
    ]);
});

test('supabase/storage-policies gives each bucket without a policy the fingerprint of its table path', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['supabase']),
        'supabase/config.toml': TWO_BUCKETS.config,
    });
    expect(await runSandboxCheck(sandbox.path, 'supabase/storage-policies')).toMatchObject([...TWO_BUCKETS.findings]);
});

test.each([...STORAGE_POLICIES])(
    "a storage policy counts a bucket_id = 'name' condition on storage.objects, not a lookalike: $name",
    async ({ sql, allowed }) => {
        const path = 'supabase/migrations/20261005000000_policy.sql';
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['supabase'], { level: 'all' }),
            'supabase/config.toml': AVATARS_BUCKET_CONFIG,
            [path]: sql,
        });
        const findings = await runSandboxCheck(sandbox.path, 'supabase/storage-policies');
        expect(findings.map(({ file, rule }) => ({ file, rule }))).toStrictEqual(
            allowed ? [] : [{ file: 'supabase/config.toml', rule: 'bucket-policy' }],
        );
    },
);
