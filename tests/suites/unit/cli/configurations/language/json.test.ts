import { test, expect } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import { planSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test('v8r leaves out the mise files of .config and mise folders, and the mise file of an environment', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([]),
        'renovate.json': '{}\n',
        '.config/mise.toml': '[tools]\n',
        'mise/config.toml': '[tools]\n',
        'mise.production.toml': '[tools]\n',
    });
    const planned = planSandboxCheck(await openSession(sandbox.path), 'json/v8r');
    expect(planned.files.map(({ path }) => path)).toStrictEqual(['renovate.json']);
});
