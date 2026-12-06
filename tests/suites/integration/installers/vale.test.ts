import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { getTool } from '#cli/manifests/tools.ts';
import { openSession } from '#cli/engine/session.ts';
import { CLI_BIN } from '#tests/setup/cli/commands.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { listHostCheckTools } from '#cli/engine/plan/tools.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { changeSandbox } from '#tests/setup/sandboxes/changes.ts';
import { rm, chmod, readFile, writeFile } from 'node:fs/promises';
import { buildToolInstall } from '#cli/tools/installers/install.ts';
import { installValePackages } from '#cli/tools/installers/vale.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { GSPOT_PATHS, GSPOT_INSTALL } from '#cli/config/manifests.ts';
import { writeProgramCommand } from '#tests/setup/system/programs.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { PREVIOUS_BYTES, VALE_PACKAGES_INI } from '#tests/config/setup/configurations.ts';

import {
    PROSE_SANDBOX,
    GOOGLE_RULE_PATH,
    STRAY_STYLE_PATH,
    AUTHORED_VALE_FILES,
} from '#tests/config/integration/prose.ts';

const installedSandbox = createSharedSandbox(PROSE_SANDBOX);

test('gspot install restores deleted Vale dictionaries, and prose/vale passes again', async () => {
    const { root } = installedSandbox();
    await rm(join(root, GSPOT_PATHS.valePackages, 'config', 'dictionaries'), { recursive: true });
    const brokenOutput = await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', 'prose/vale', '--json'], {
        cwd: root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    const broken = { ...brokenOutput, report: runReportSchema.parse(JSON.parse(brokenOutput.stdout)) };
    expect(broken.code, 'a Vale that cannot run is an error, never a pass').toBe(2);
    expect(broken.report.checks).toMatchObject([{ check: 'prose/vale', status: 'missing' }]);
    const installed = await spawnCommand([process.execPath, CLI_BIN, 'install'], {
        cwd: root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    expect(installed.code, installed.stdout + installed.stderr).toBe(0);
    const correctedOutput = await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', 'prose/vale', '--json'], {
        cwd: root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    const corrected = { ...correctedOutput, report: runReportSchema.parse(JSON.parse(correctedOutput.stdout)) };
    expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
    expect(corrected.report.checks).toMatchObject([{ check: 'prose/vale', status: 'passed', findings: [] }]);
});

test('a Vale reinstall for new package releases deletes a package gspot no longer ships', async () => {
    const sandbox = installedSandbox();
    await using _change = await changeSandbox(sandbox, AUTHORED_VALE_FILES);
    await writeFile(join(sandbox.root, GSPOT_PATHS.valeReleases), '{}\n');
    await createFileTree(sandbox.root, { [`${GSPOT_PATHS.valePackages}/Retired/terms.yml`]: 'old rule\n' });
    const installed = await spawnCommand([process.execPath, CLI_BIN, 'install'], {
        cwd: sandbox.root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    expect(installed.code, installed.stdout + installed.stderr).toBe(0);
    expect(existsSync(join(sandbox.root, `${GSPOT_PATHS.valePackages}/Retired`))).toBe(false);
    expect(existsSync(join(sandbox.root, GOOGLE_RULE_PATH))).toBe(true);
    expect({
        authored: await readFile(join(sandbox.root, 'authored.txt'), 'utf8'),
        stray: existsSync(join(sandbox.root, STRAY_STYLE_PATH)),
    }).toStrictEqual({ authored: AUTHORED_VALE_FILES.files['authored.txt'], stray: false });
});

test('a Vale reinstall for new package releases replaces an edited package and keeps the authored files', async () => {
    const sandbox = installedSandbox();
    await using _change = await changeSandbox(sandbox, AUTHORED_VALE_FILES);
    await writeFile(join(sandbox.root, GSPOT_PATHS.valeReleases), '{}\n');
    const previous = await readFile(join(sandbox.root, GOOGLE_RULE_PATH));
    await chmod(join(sandbox.root, GOOGLE_RULE_PATH), 0o644);
    await writeFile(join(sandbox.root, GOOGLE_RULE_PATH), 'edited\n');
    const installed = await spawnCommand([process.execPath, CLI_BIN, 'install'], {
        cwd: sandbox.root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    expect(installed.code, installed.stdout + installed.stderr).toBe(0);
    expect(await readFile(join(sandbox.root, GOOGLE_RULE_PATH))).toStrictEqual(previous);
});

test('a failed Vale package install reports its error and keeps the installed packages', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['prose'], { level: 'all' }),
        [GSPOT_PATHS.valeConfig]: VALE_PACKAGES_INI,
        [`${GSPOT_PATHS.valePackages}/Google/terms.yml`]: PREVIOUS_BYTES,
        'guide.md': 'Authored text.\n',
    });

    const session = await openSession(sandbox.path);
    const tool = getTool(readConfigurations().values(), 'vale');
    const miseBin = join(sandbox.path, 'mise/bin');
    await writeProgramCommand(
        sandbox.path,
        'mise/bin/vale',
        'fakes/tool',
        '--version-line',
        String(tool.version),
        '--stderr',
        'Registry request failed: https://alex:synthetic-password@example.com/styles.zip',
        '--exit',
        '7',
    );
    const request = await buildToolInstall(session, { checkTools: listHostCheckTools(session), rerun: GSPOT_INSTALL });
    const failure = await captureRejection(installValePackages(request, [miseBin]));
    expect(failure.message).toContain('https://[redacted]@example.com/styles.zip');
    expect(await readFile(join(sandbox.path, `${GSPOT_PATHS.valePackages}/Google/terms.yml`), 'utf8')).toBe(
        PREVIOUS_BYTES,
    );
});
