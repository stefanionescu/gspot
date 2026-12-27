import { test, expect } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import { CLI_BIN } from '#tests/setup/cli/commands.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test('licenses/allowed reads the license of a locked package from osv-scanner', async () => {
    const lockfile = JSON.stringify({
        name: 'example',
        version: '1.0.0',
        lockfileVersion: 3,
        requires: true,
        packages: {
            '': {
                name: 'example',
                version: '1.0.0',
                dependencies: { 'caniuse-lite': '1.0.30001700', lodash: '4.17.21' },
            },
            'node_modules/caniuse-lite': { version: '1.0.30001700' },
            'node_modules/lodash': { version: '4.17.21' },
        },
    });
    const allowed = '[licenses]\nallowed = ["MIT"]\n';
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['licenses'], { tables: allowed }),
        'package-lock.json': lockfile,
    });
    const root = sandbox.path;
    using generationSession = await openSession(root);
    await writeEveryGeneratedFile(generationSession, openFileSystem(root));
    const command = ['check', '--only', 'licenses/allowed', '--json'];
    const failedOutput = await spawnCommand([process.execPath, CLI_BIN, ...command], {
        cwd: root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    const failed = { ...failedOutput, report: runReportSchema.parse(JSON.parse(failedOutput.stdout)) };
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    expect(failed.report.checks.flatMap(({ findings }) => findings)).toStrictEqual([
        matchFields({
            file: 'package-lock.json',
            line: 1,
            rule: 'disallowed-license',
            message: expect.stringMatching(/caniuse-lite@1\.0\.30001700.*CC-BY-4\.0/u) as string,
        }),
    ]);
});
