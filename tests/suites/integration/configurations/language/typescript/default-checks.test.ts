import { join } from 'node:path';
import { writeFile, appendFile } from 'node:fs/promises';
import { test, expect, describe, beforeAll } from 'bun:test';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { writeSandboxFiles } from '#tests/setup/cli/generated-files.ts';
import { writeSandboxChanges } from '#tests/setup/sandboxes/changes.ts';
import { assertCheckSample, runCheckOnChanges } from '#tests/setup/cli/samples.ts';
import { CLI_BIN, parseRunResult, listFindingRows } from '#tests/setup/cli/commands.ts';

import {
    SAMPLE_CHECKS,
    LATER_RULE_CASE,
    UNUSED_FILE_CASE,
    TYPESCRIPT_SANDBOX,
    REFUSED_IMPORT_CASE,
    TEST_FILE_RULE_CASE,
    ARCHITECTURE_SETTINGS,
    TYPESCRIPT_ALIAS_FILES,
    TYPESCRIPT_ALIAS_IGNORES,
} from '#tests/config/integration/typescript.ts';

describe('after the shared TypeScript sandbox installs its tools', () => {
    const installedSandbox = createSharedSandbox(TYPESCRIPT_SANDBOX);

    beforeAll(async () => {
        await appendFile(join(installedSandbox().root, 'gspot.toml'), ARCHITECTURE_SETTINGS);
        await writeSandboxFiles(installedSandbox().root);
    });

    test.each([REFUSED_IMPORT_CASE, LATER_RULE_CASE, TEST_FILE_RULE_CASE, UNUSED_FILE_CASE])(
        '$check reports $expected.file and passes after the fix',
        async (sample) => {
            await assertCheckSample(installedSandbox(), sample, runCheckOnChanges);
        },
    );

    test('the sample TypeScript repository passes every check that init selects for it', async () => {
        const { root } = installedSandbox();
        const checked = parseRunResult(
            await spawnCommand([process.execPath, CLI_BIN, 'check', '--json'], {
                cwd: root,
                env: { ...GSPOT_ENVIRONMENT },
            }),
        );
        expect(checked.code, checked.stdout + checked.stderr).toBe(0);
        const passed = new Set(
            checked.report.checks.filter(({ status }) => status === 'passed').map(({ check }) => check),
        );
        expect(SAMPLE_CHECKS.filter((check) => !passed.has(check))).toStrictEqual([]);
    });

    test('ESLint resolves a shared alias inside each TypeScript project and ignores example cycles', async () => {
        const sandbox = installedSandbox();
        const settings = buildSandboxSettings(['typescript'], {
            level: 'all',
            scopes: [{ path: 'app', configurations: ['typescript'] }],
            tables: TYPESCRIPT_ALIAS_IGNORES,
        });
        await using changes = await writeSandboxChanges(sandbox, {
            files: { 'gspot.toml': settings, ...TYPESCRIPT_ALIAS_FILES },
        });
        const commandArguments = ['check', '--only', 'javascript/import-cycles', '--json'];
        const failed = parseRunResult(await sandbox.run(sandbox.root, commandArguments));
        expect(failed.code, failed.stdout + failed.stderr).toBe(1);
        expect(listFindingRows(failed.report)).toStrictEqual([
            { file: 'app/src/main.ts', line: 1, rule: 'import-x/no-cycle' },
            { file: 'app/src/peer.ts', line: 1, rule: 'import-x/no-cycle' },
        ]);
        await writeFile(join(sandbox.root, 'app/src/peer.ts'), TYPESCRIPT_ALIAS_FILES['src/peer.ts']);
        const corrected = parseRunResult(await sandbox.run(sandbox.root, commandArguments));
        expect(corrected.code, corrected.stderr + corrected.stdout).toBe(0);
        expect(corrected.report.checks).toMatchObject([
            { check: 'javascript/import-cycles', scope: '', status: 'passed', findings: [] },
            { check: 'javascript/import-cycles', scope: 'app', status: 'passed', findings: [] },
        ]);
    });
});
