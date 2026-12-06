import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { rm, writeFile } from 'node:fs/promises';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { CLI_BIN } from '#tests/setup/cli/commands.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { writeSandboxChanges } from '#tests/setup/sandboxes/changes.ts';

import {
    COMPILER_SOURCE,
    JSCONFIG_SANDBOX,
    KNIP_FOLDER_FILES,
    OWN_TYPESCRIPT_RESULTS,
} from '#tests/config/integration/javascript.ts';

const installedSandbox = createSharedSandbox(JSCONFIG_SANDBOX);

test("javascript/tsc uses gspot's own TypeScript when the project has none", async () => {
    const { root } = installedSandbox();
    const sourceFiles = {
        'gspot.toml': buildSandboxSettings(['javascript'], { level: 'all' }),
        'package.json': '{"private":true,"type":"module"}\n',
        'source.js': COMPILER_SOURCE,
    };
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: sourceFiles,
        removed: Object.keys(JSCONFIG_SANDBOX.files).filter(
            (path) => path !== '.gitignore' && !Object.hasOwn(sourceFiles, path),
        ),
    });
    const brokenOutput = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--only', 'javascript/tsc', '--json', '--verbose'],
        { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
    );
    const broken = { ...brokenOutput, report: runReportSchema.parse(JSON.parse(brokenOutput.stdout)) };
    expect(broken.code, broken.stdout + broken.stderr).toBe(1);
    expect(broken.report.checks).toMatchObject([...OWN_TYPESCRIPT_RESULTS]);
    expect(broken.report.checks[0]!.command![1]).toBe(join(root, GSPOT_PATHS.nodeModules, 'typescript/bin/tsc'));
    await writeFile(join(root, 'source.js'), 'export const value = 1;\n');
    const correctedOutput = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--only', 'javascript/tsc', '--json'],
        { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
    );
    const corrected = { ...correctedOutput, report: runReportSchema.parse(JSON.parse(correctedOutput.stdout)) };
    expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
    expect(corrected.report.checks).toMatchObject([{ check: 'javascript/tsc', status: 'passed', findings: [] }]);
});

test('Knip checks an independent package with directory instead of workspace', async () => {
    const { root } = installedSandbox();
    const sourceFiles = {
        'gspot.toml': buildSandboxSettings(['javascript'], { scopes: [{ path: 'docs', configurations: [] }] }),
        ...KNIP_FOLDER_FILES,
    };
    await using _changes = await writeSandboxChanges(installedSandbox(), {
        files: sourceFiles,
        removed: Object.keys(JSCONFIG_SANDBOX.files).filter(
            (path) => path !== '.gitignore' && !Object.hasOwn(sourceFiles, path),
        ),
    });
    const resultOutput = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--only', 'javascript/knip', '--json'],
        { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
    );
    const result = { ...resultOutput, report: runReportSchema.parse(JSON.parse(resultOutput.stdout)) };
    expect(result.code, result.stdout + result.stderr).toBe(0);
    expect(result.report.checks.map(({ scope, status }) => ({ scope, status }))).toStrictEqual([
        { scope: '', status: 'passed' },
        { scope: 'docs', status: 'passed' },
    ]);
    await writeFile(join(root, 'docs/unused.js'), 'export const unused = 1;\n');
    const unusedOutput = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--only', 'javascript/knip', '--json'],
        { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
    );
    const unused = { ...unusedOutput, report: runReportSchema.parse(JSON.parse(unusedOutput.stdout)) };
    await rm(join(root, 'docs/unused.js'));
    expect(unused.code, unused.stdout + unused.stderr).toBe(1);
    expect(unused.report.checks.find(({ scope }) => scope === 'docs')).toMatchObject({
        status: 'failed',
        findings: [{ file: 'docs/unused.js' }],
    });
});
