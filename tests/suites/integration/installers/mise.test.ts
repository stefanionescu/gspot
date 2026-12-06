import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { join, dirname } from 'node:path';
import { stringify } from '@decimalturn/toml-patch';
import { OPERATING_SYSTEMS } from '#cli/config/system.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { MISE_CHECKSUM_MISMATCH } from '#cli/config/tools/mise.ts';

test('a locked mise install of a download with another checksum prints the mismatch lines that gspot repeats', async () => {
    using server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: () => new Response('teller archive') });
    const platform =
        OPERATING_SYSTEMS.find((platform) => platform.nodeName === process.platform)?.name ?? process.platform;
    const arch = process.arch;
    const locked = {
        url: `http://127.0.0.1:${String(server.port)}/teller.tar.gz`,
        checksum: `sha256:${'0'.repeat(64)}`,
    };
    await using sandbox = await testdir({
        'mise.toml': '[tools]\n"github:example/teller" = "1.0.0"\n',
        'mise.lock': stringify({
            tools: {
                'github:example/teller': [
                    { version: '1.0.0', backend: 'github:example/teller', [`platforms.${platform}-${arch}`]: locked },
                ],
            },
        }),
    });
    const result = await spawnCommand(['mise', 'install'], {
        cwd: sandbox.path,
        env: {
            MISE_LOCKED: '1',
            MISE_CONFIG_DIR: join(sandbox.path, 'config'),
            MISE_DATA_DIR: join(sandbox.path, 'data'),
            MISE_STATE_DIR: join(sandbox.path, 'state'),
            MISE_CACHE_DIR: join(sandbox.path, 'cache'),
            MISE_TRUSTED_CONFIG_PATHS: join(sandbox.path, 'mise.toml'),
            MISE_CEILING_PATHS: dirname(sandbox.path),
        },
    });
    expect(result.code, result.stdout + result.stderr).toBe(1);
    const mismatch = MISE_CHECKSUM_MISMATCH.exec(`${result.stdout}\n${result.stderr}`)?.[0];
    expect(mismatch).toContain(locked.url);
    expect(mismatch).toContain(`\nExpected: ${locked.checksum}\nActual:`);
});
