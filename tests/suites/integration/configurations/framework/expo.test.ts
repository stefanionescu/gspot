import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import type { Finding } from '#cli/types/engine.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { spawnGspot, parseRunResult, parsePassingReport } from '#tests/setup/cli/commands.ts';
import { EXPO_SANDBOX, EXPO_APP_CONFIG_FINDING } from '#tests/config/integration/components.ts';

const installedSandbox = createSharedSandbox(EXPO_SANDBOX);

test('expo/expo-doctor reports the android field of app.json in a project that holds an android folder', async () => {
    const commandArguments = ['check', '--only', 'expo/expo-doctor', '--json'];
    const { root } = installedSandbox();
    const output = await spawnGspot(root, commandArguments);
    expect(output.code, output.stdout + output.stderr).toBe(1);
    const { checks } = parseRunResult(output).report;
    expect(checks.flatMap(({ findings }) => findings)).toContainEqual(matchFields<Finding>(EXPO_APP_CONFIG_FINDING));
    await writeFile(join(root, 'app.json'), '{"expo":{"name":"Example","slug":"example"}}\n');
    const corrected = await spawnGspot(root, commandArguments);
    expect(parsePassingReport(corrected).checks).toMatchObject([{ check: 'expo/expo-doctor', scope: '' }]);
});
