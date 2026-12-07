import { test, expect } from 'bun:test';
import { join, dirname } from 'node:path';
import { parse } from '@decimalturn/toml-patch';
import { getTool } from '#cli/manifests/tools.ts';
import { UV_PROGRAM } from '#cli/config/system.ts';
import { testdir, createFileTree } from 'testdirs';
import { runReportSchema } from '#cli/schemas/engine.ts';
import cliPackage from '#cli-package' with { type: 'json' };
import { MISE_CONFIG_FILE } from '#cli/config/manifests.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { runtimePinsSchema } from '#tests/schemas/setup.ts';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { listFindingRows } from '#tests/setup/cli/commands.ts';
import { host, findMissingBuild } from '#cli/tools/host-builds.ts';
import { commitAll, runGitStep } from '#tests/setup/system/git.ts';
import { REPOSITORY_ROOT } from '#tests/setup/runner/run-folder.ts';
import { SWIFT_TUTORIAL, PYTHON_TUTORIAL } from '#tests/config/e2e.ts';
import { spawnCommand, spawnBlockingCommand } from '#tests/setup/system/processes.ts';

const hasSwiftlintBuild = findMissingBuild(getTool(readConfigurations().values(), 'swiftlint'), host) === undefined;

async function runQuickstart(tutorial: typeof PYTHON_TUTORIAL | typeof SWIFT_TUTORIAL): Promise<void> {
    await using sandbox = await testdir();
    const root = join(sandbox.path, tutorial.folder);
    await mkdir(root);
    const environment = {
        MISE_CONFIG_DIR: join(sandbox.path, 'config'),
        MISE_DATA_DIR: join(sandbox.path, 'data'),
        MISE_STATE_DIR: join(sandbox.path, 'state'),
        MISE_CACHE_DIR: join(sandbox.path, 'cache'),
        MISE_CEILING_PATHS: dirname(root),
        // The quickstart page pins Node.js, so the version that the CI job on the minimum Node.js sets does not apply.
        MISE_NODE_VERSION: undefined,
    };
    const pins = await readFile(join(REPOSITORY_ROOT, MISE_CONFIG_FILE), 'utf8');
    const runtimePins = runtimePinsSchema.parse(parse(pins)).tools;
    const uvPin = String(getTool(readConfigurations().values(), UV_PROGRAM).version);
    for (const command of [
        ['mise', 'use', `node@${runtimePins.node}`, `uv@${uvPin}`, `npm:@gspothq/cli@${cliPackage.version}`],
        ...tutorial.projectCommands,
        ['git', 'init', '--quiet'],
    ]) {
        const created = await spawnCommand([...command], { cwd: root, env: environment });
        expect(created.code, created.stdout + created.stderr).toBe(0);
    }
    await createFileTree(root, tutorial.files);
    commitAll(root);
    const gspotCommand = ['mise', 'exec', '--', 'gspot'];
    for (const { gspotArguments, code } of [
        { gspotArguments: ['init'], code: 0 },
        { gspotArguments: ['check'], code: tutorial.firstCheckCode },
        { gspotArguments: ['check', '--fix'], code: 0 },
        { gspotArguments: ['check'], code: 0 },
    ]) {
        const command = [...gspotCommand, ...gspotArguments];
        const result = await spawnCommand(command, { cwd: root, env: environment });
        expect(result.code, `${command.join(' ')}\n${result.stdout}${result.stderr}`).toBe(code);
    }
    runGitStep(root, ['add', '-A']);
    const committed = spawnBlockingCommand(['git', 'commit', '-qm', 'chore: Set up gspot'], {
        cwd: root,
        env: environment,
    });
    expect(committed.code, committed.stdout + committed.stderr).toBe(0);
    await writeFile(join(root, tutorial.sourcePath), tutorial.invalidSource);
    const command = [...gspotCommand, 'check', '--only', tutorial.check, '--json'];
    const rejected = await spawnCommand(command, { cwd: root, env: environment });
    expect(rejected.code, rejected.stdout + rejected.stderr).toBe(1);
    const rejectedRows = listFindingRows(runReportSchema.parse(JSON.parse(rejected.stdout)));
    expect(rejectedRows).toStrictEqual([{ file: tutorial.sourcePath, line: tutorial.line, rule: tutorial.rule }]);
    assertCommitRejected(root, tutorial.rule, environment);
    runGitStep(root, ['restore', '--source=HEAD', '--staged', '--worktree', '--', tutorial.sourcePath]);
    const corrected = await spawnCommand(command, { cwd: root, env: environment });
    expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
}

function assertCommitRejected(root: string, rule: string, environment: Record<string, string | undefined>): void {
    runGitStep(root, ['add', '-A']);
    const refused = spawnBlockingCommand(['git', 'commit', '-qm', 'feat: Add invalid source'], {
        cwd: root,
        env: environment,
    });
    expect(refused.code, refused.stdout + refused.stderr).toBe(1);
    expect(refused.stdout + refused.stderr).toContain(rule);
}

// Each quickstart works in its own folders and mise store, so the two run at once and the shard waits for the slower.
test.concurrent(
    'a Python project reports its finding through the installed hook and passes after the fix',
    async () => {
        await runQuickstart(PYTHON_TUTORIAL);
    },
);

test.concurrent.skipIf(!hasSwiftlintBuild || Bun.which('swift') === null)(
    'a Swift project reports its finding through the installed hook and passes after the fix',
    async () => {
        await runQuickstart(SWIFT_TUTORIAL);
    },
);
