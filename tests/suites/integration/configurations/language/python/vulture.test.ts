import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { USED_SOURCE, UNUSED_FUNCTION } from '#tests/config/integration/python.ts';
import { spawnGspot, parseRunResult, listFindingRows, parsePassingReport } from '#tests/setup/cli/commands.ts';

test('python/vulture reports an unused function at its line and passes once it goes', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['python'], { level: 'all' }),
        'pyproject.toml': '[project]\nname = "example"\nversion = "1.0.0"\ndependencies = []\n',
        'totals.py': USED_SOURCE + UNUSED_FUNCTION,
    });

    const installed = await spawnGspot(sandbox.path, ['install']);
    expect(installed.code, installed.stdout + installed.stderr).toBe(0);
    const commandArguments = ['check', '--only', 'python/vulture', '--json'];
    const failed = await spawnGspot(sandbox.path, commandArguments);
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    const failedRows = listFindingRows(parseRunResult(failed).report);
    expect(failedRows).toStrictEqual([{ file: 'totals.py', line: 12, rule: 'unused-function' }]);
    await writeFile(join(sandbox.path, 'totals.py'), USED_SOURCE);
    const corrected = await spawnGspot(sandbox.path, commandArguments);
    expect(parsePassingReport(corrected).checks).toMatchObject([{ check: 'python/vulture', scope: '' }]);
});
