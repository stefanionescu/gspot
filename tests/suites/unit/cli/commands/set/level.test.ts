import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import { runGspot } from '#tests/setup/cli/commands.ts';
import { readTree } from '#tests/setup/system/files.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test('setting level all and unsetting it restores every generated file and its bytes', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['typescript', 'python']),
        'main.ts': 'export const port = 8080;\n',
        'main.py': 'PORT = 8080\n',
        'README.md': '# Example\n',
    });
    using session = await openSession(sandbox.path);
    await writeEveryGeneratedFile(session, openFileSystem(sandbox.path));
    const before = await readTree(sandbox.path);
    const all = await runGspot(sandbox.path, ['set', 'level', 'all']);
    expect(all.code, all.stdout + all.stderr).toBe(0);
    expect(existsSync(join(sandbox.path, '.gspot/configurations/prose/vale.ini'))).toBe(true);
    const restored = await runGspot(sandbox.path, ['unset', 'level']);
    expect(restored.code, restored.stdout + restored.stderr).toBe(0);
    expect(await readTree(sandbox.path)).toStrictEqual(before);
});
