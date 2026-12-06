import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { CLI_BIN, listFindingRows } from '#tests/setup/cli/commands.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { USED_SOURCE, UNUSED_FUNCTION } from '#tests/config/integration/python.ts';

test('python/vulture reports an unused function at its line and passes once it goes', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['python'], { level: 'all' }),
        'pyproject.toml': '[project]\nname = "example"\nversion = "1.0.0"\ndependencies = []\n',
        'totals.py': USED_SOURCE + UNUSED_FUNCTION,
    });
    const options = { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } };
    const installed = await spawnCommand([process.execPath, CLI_BIN, 'install'], options);
    expect(installed.code, installed.stdout + installed.stderr).toBe(0);
    const command = [process.execPath, CLI_BIN, 'check', '--only', 'python/vulture', '--json'];
    const failed = await spawnCommand(command, options);
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    const failedRows = listFindingRows(runReportSchema.parse(JSON.parse(failed.stdout)));
    expect(failedRows).toStrictEqual([{ file: 'totals.py', line: 12, rule: 'unused-function' }]);
    await writeFile(join(sandbox.path, 'totals.py'), USED_SOURCE);
    const corrected = await spawnCommand(command, options);
    expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
    const correctedRows = listFindingRows(runReportSchema.parse(JSON.parse(corrected.stdout)));
    expect(correctedRows).toStrictEqual([]);
});
