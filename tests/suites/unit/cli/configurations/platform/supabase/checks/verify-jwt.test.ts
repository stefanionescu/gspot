import { test, expect } from 'bun:test';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test('supabase/verify-jwt reports verify_jwt = false without a comment on its line', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['supabase']),
        'supabase/config.toml':
            '[functions.webhook]\nverify_jwt = false\n\n[functions.hook]\nverify_jwt = false # A signed webhook.\n\n[functions.user]\nverify_jwt = true\n',
    });
    const findings = await runSandboxCheck(sandbox.path, 'supabase/verify-jwt');
    expect(findings.map(({ rule, line }) => ({ rule, line }))).toStrictEqual([{ rule: 'verify-jwt', line: 2 }]);
});
