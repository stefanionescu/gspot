import { test, expect } from 'bun:test';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { UNEXPLAINED_VERIFY_JWT_FORMS } from '#tests/config/configurations/platform/supabase.ts';

test('supabase/verify-jwt reports verify_jwt = false without a comment on its line', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['supabase']),
        'supabase/config.toml':
            '[functions.webhook]\nverify_jwt = false\n\n[functions.hook]\nverify_jwt = false # A signed webhook.\n\n[functions.user]\nverify_jwt = true\n',
    });
    const findings = await runSandboxCheck(sandbox.path, 'supabase/verify-jwt');
    expect(findings.map(({ rule, line }) => ({ rule, line }))).toStrictEqual([{ rule: 'verify-jwt', line: 2 }]);
});

test.each([...UNEXPLAINED_VERIFY_JWT_FORMS])(
    'supabase/verify-jwt reports verify_jwt = false with $name',
    async ({ config, line }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['supabase']),
            'supabase/config.toml': config,
        });
        expect(await runSandboxCheck(sandbox.path, 'supabase/verify-jwt')).toMatchObject([
            { rule: 'verify-jwt', line },
        ]);
    },
);
