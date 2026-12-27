import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { openSession } from '#cli/engine/session.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { fakeToolExecutables } from '#tests/setup/cli/tools.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test('osv-scanner reads each lockfile of the repository at any size, apart from ignored folders and the files of gspot', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { tables: '[repository]\nmax_file_kilobytes = 0\n' }),
        'uv.lock': 'version = 1\n',
        'app/requirements.txt': '',
        '.gspot/bun.lock': '',
        '.claude/worktrees/copy/uv.lock': '',
        '.claude/worktrees/copy/.gspot/bun.lock': '',
    });
    await writeFile(join(sandbox.path, '.git/info/exclude'), '.claude/worktrees/\n');
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    using _pins = fakeToolExecutables(['osv-scanner']);
    using _spawn = fakeCommands('osv-scanner', (command, options) => {
        const results = command
            .filter((argument) => argument.startsWith('--lockfile=:'))
            .map((argument) => ({
                source: { path: join(options.cwd, argument.slice('--lockfile=:'.length)), type: 'lockfile' },
                packages: [
                    {
                        package: { name: 'django', version: '2.0.0', ecosystem: 'PyPI' },
                        vulnerabilities: [{ id: 'GHSA-1', summary: 'Denial of service.' }],
                    },
                ],
            }));
        return Promise.resolve({
            code: 1,
            stdout: JSON.stringify({ results }),
            stderr: '',
            end: 'exited',
            duration: 1,
        });
    });
    const findings = await runSandboxCheck(sandbox.path, 'dependencies/osv-scanner');
    expect(findings.map(({ file }) => file)).toStrictEqual(['app/requirements.txt', 'uv.lock']);
});
