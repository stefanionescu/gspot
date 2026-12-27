import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { commitAll } from '#tests/setup/system/git.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { linkInstalledModules } from '#tests/setup/sandboxes/node-modules.ts';
import { CLI_BIN, listFindingRows, parsePassingReport } from '#tests/setup/cli/commands.ts';

import {
    DRIZZLE_META_FILES,
    DRIZZLE_COLUMN_FILES,
    DRIZZLE_PROJECT_FILES,
    DRIZZLE_MIGRATION_FILE,
} from '#tests/config/integration/sql.ts';

test('drizzle/stale-migrations passes on the migrations that drizzle-kit generate writes, and reports them after a column joins the schema', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['drizzle']),
        ...DRIZZLE_PROJECT_FILES,
    });
    await linkInstalledModules(join(sandbox.path, 'node_modules'));
    const generated = await spawnCommand(['node', join(sandbox.path, 'node_modules/drizzle-kit/bin.cjs'), 'generate'], {
        cwd: sandbox.path,
    });
    expect(generated.code, generated.stdout + generated.stderr).toBe(0);
    commitAll(sandbox.path);
    const command = [process.execPath, CLI_BIN, 'check', '--only', 'drizzle/stale-migrations', '--json'];
    const options = { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } };
    const fresh = await spawnCommand(command, options);
    expect(parsePassingReport(fresh).checks).toMatchObject([{ check: 'drizzle/stale-migrations', scope: '' }]);
    await createFileTree(sandbox.path, DRIZZLE_COLUMN_FILES);
    const stale = await spawnCommand(command, options);
    expect(stale.code, stale.stdout + stale.stderr).toBe(1);
    const report = runReportSchema.parse(JSON.parse(stale.stdout));
    expect(listFindingRows(report)).toStrictEqual([
        { file: expect.stringMatching(DRIZZLE_MIGRATION_FILE) as string, line: 1, rule: 'stale' },
        ...DRIZZLE_META_FILES.map((file) => ({ file, line: 1, rule: 'stale' })),
    ]);
});
