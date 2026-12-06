import { join } from 'node:path';
import { appendFile } from 'node:fs/promises';
import { openSession } from '#cli/engine/session.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { CLI_BIN } from '#tests/setup/cli/commands.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { test, expect, describe, beforeAll } from 'bun:test';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { assertCheckSample, runCheckOnChanges } from '#tests/setup/cli/samples.ts';

import {
    SAMPLE_CHECKS,
    LATER_RULE_CASE,
    UNUSED_FILE_CASE,
    TYPESCRIPT_SANDBOX,
    REFUSED_IMPORT_CASE,
    TEST_FILE_RULE_CASE,
    ARCHITECTURE_SETTINGS,
} from '#tests/config/integration/typescript.ts';

describe('after the shared TypeScript sandbox installs its tools', () => {
    const installedSandbox = createSharedSandbox(TYPESCRIPT_SANDBOX);

    beforeAll(async () => {
        await appendFile(join(installedSandbox().root, 'gspot.toml'), ARCHITECTURE_SETTINGS);
        using generationSession = await openSession(installedSandbox().root);
        await writeEveryGeneratedFile(generationSession, openFiles(installedSandbox().root));
    });

    test.each([REFUSED_IMPORT_CASE, LATER_RULE_CASE, TEST_FILE_RULE_CASE, UNUSED_FILE_CASE])(
        '$check reports $expected.file and passes after the fix',
        async (sample) => {
            await assertCheckSample(installedSandbox(), sample, runCheckOnChanges);
        },
    );

    test('the sample TypeScript repository passes every check that init selects for it', async () => {
        const { root } = installedSandbox();
        const checkedOutput = await spawnCommand([process.execPath, CLI_BIN, 'check', '--json'], {
            cwd: root,
            env: { ...GSPOT_ENVIRONMENT },
        });
        const checked = { ...checkedOutput, report: runReportSchema.parse(JSON.parse(checkedOutput.stdout)) };
        expect(checked.code, checked.stdout + checked.stderr).toBe(0);
        const passed = new Set(
            checked.report.checks.filter(({ status }) => status === 'passed').map(({ check }) => check),
        );
        expect(SAMPLE_CHECKS.filter((check) => !passed.has(check))).toStrictEqual([]);
    });
});
