import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import type { Finding } from '#cli/types/engine.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { CLI_BIN, parsePassingReport } from '#tests/setup/cli/commands.ts';
import { EXPO_SANDBOX, EXPO_APP_CONFIG_FINDING } from '#tests/config/integration/components.ts';

const installedSandbox = createSharedSandbox(EXPO_SANDBOX);

test('expo/expo-doctor reports the android field of app.json in a project that holds an android folder', async () => {
    const command = [process.execPath, CLI_BIN, 'check', '--only', 'expo/expo-doctor', '--json'];
    const options = {
        cwd: installedSandbox().root,
        env: { ...GSPOT_ENVIRONMENT },
    };
    const output = await spawnCommand(command, options);
    expect(output.code, output.stdout + output.stderr).toBe(1);
    const { checks } = runReportSchema.parse(JSON.parse(output.stdout));
    expect(checks.flatMap(({ findings }) => findings)).toContainEqual(matchFields<Finding>(EXPO_APP_CONFIG_FINDING));
    await writeFile(join(options.cwd, 'app.json'), '{"expo":{"name":"Example","slug":"example"}}\n');
    const corrected = await spawnCommand(command, options);
    expect(parsePassingReport(corrected).checks).toMatchObject([{ check: 'expo/expo-doctor', scope: '' }]);
});
