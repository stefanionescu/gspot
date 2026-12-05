import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { commitAll } from '#tests/setup/system/git.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { fakeToolExecutables } from '#tests/setup/cli/tools.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { buildProcessResult } from '#tests/setup/system/processes.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { CLOUDFLARE_ENV_SOURCE } from '#tests/config/configurations/shared.ts';

function fakeWranglerTypes(source: string) {
    return fakeCommands().mockImplementation(async (_commandArguments, options) => {
        await writeFile(join(options.cwd, 'cloudflare-env.d.ts'), source);
        return buildProcessResult();
    });
}

test('an OpenNext scope checks cloudflare-env.d.ts against CloudflareEnv, and reports the file until Git tracks it', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], {
            scopes: [{ path: 'workers/api', configurations: ['cloudflare'] }],
            tables: '[scope.cloudflare]\ntypes_file = "cloudflare-env.d.ts"\ntypes_interface = "CloudflareEnv"\n',
        }),
        'workers/api/wrangler.jsonc': '{ "name": "shop" }\n',
    });
    commitAll(sandbox.path);
    await writeFile(join(sandbox.path, 'workers/api/cloudflare-env.d.ts'), CLOUDFLARE_ENV_SOURCE);
    using run = fakeWranglerTypes(CLOUDFLARE_ENV_SOURCE);
    using _pins = fakeToolExecutables(['wrangler']);
    const untracked = await runSandboxCheck(sandbox.path, 'cloudflare/stale-types', { scope: 'workers/api' });
    expect(untracked.map(({ file, rule }) => ({ file, rule }))).toStrictEqual([
        { file: 'workers/api/cloudflare-env.d.ts', rule: 'untracked' },
    ]);
    expect(run).not.toHaveBeenCalled();
    commitAll(sandbox.path);
    expect(await runSandboxCheck(sandbox.path, 'cloudflare/stale-types', { scope: 'workers/api' })).toStrictEqual([]);
    expect(run.mock.calls.map(([command]) => command.slice(1))).toStrictEqual([
        ['types', 'cloudflare-env.d.ts', '--env-interface', 'CloudflareEnv'],
    ]);
});
