import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { getTool } from '#cli/manifests/tools.ts';
import { openSession } from '#cli/engine/session.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { CLI_BIN } from '#tests/setup/cli/commands.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { CLEAN_SWIFT } from '#tests/config/setup/languages.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { changeSandbox } from '#tests/setup/sandboxes/changes.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { host, findMissingBuild } from '#cli/tools/host-builds.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

import {
    SWIFT_SANDBOX,
    SOURCE_HEADER,
    SWIFT_DOCS_SOURCE,
    SWIFT_INLINE_DOCS,
    FORMATTED_INLINE_DOCS,
    FORMATTED_DOCS_SOURCE,
    BLOCK_COMMENT_FINDINGS,
    INLINE_COMMENT_FINDINGS,
    SPACED_COMMENT_FINDINGS,
} from '#tests/config/integration/swift.ts';

const hasSwiftformatBuild = findMissingBuild(getTool(readConfigurations().values(), 'swiftformat'), host) === undefined;

const installedSandbox = createSharedSandbox(SWIFT_SANDBOX);

async function readFormatFindings(root: string, code: 0 | 1) {
    const resultOutput = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--only', 'swift/swiftformat', '--json'],
        { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
    );
    const result = { ...resultOutput, report: runReportSchema.parse(JSON.parse(resultOutput.stdout)) };
    expect(result.code, result.stdout + result.stderr).toBe(code);
    expect(result.report.checks.map(({ scope, status }) => ({ scope, status }))).toStrictEqual([
        { scope: '', status: code === 0 ? 'passed' : 'failed' },
    ]);
    return result.report.checks.flatMap(({ findings }) =>
        findings.map(({ file, line, column, rule }) => [file, line, column, rule]),
    );
}

test.skipIf(!hasSwiftformatBuild)('swiftformat keeps the source header when it fixes spacing', async () => {
    const { root } = installedSandbox();
    const path = join(root, 'Sources/App/Greeting.swift');
    await using _change = await changeSandbox(installedSandbox(), {
        files: {
            'Sources/App/Greeting.swift': SOURCE_HEADER + CLEAN_SWIFT.replace('func greeting', 'func   greeting'),
        },
    });
    const fixed = await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', 'swift/swiftformat', '--fix'], {
        cwd: root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    expect(fixed.code, fixed.stdout + fixed.stderr).toBe(0);
    expect(await readFile(path, 'utf8')).toBe(SOURCE_HEADER + CLEAN_SWIFT);
});

test.skipIf(!hasSwiftformatBuild)('at level basic, SwiftFormat leaves Swift block comments unchecked', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['swift'], { level: 'basic' }),
        'Value.swift': SWIFT_DOCS_SOURCE,
    });

    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFiles(sandbox.path));
    expect(await readFormatFindings(sandbox.path, 1)).toStrictEqual(
        SPACED_COMMENT_FINDINGS.map(([line, column, rule]) => ['Value.swift', line, column, rule]),
    );
});

test.skipIf(!hasSwiftformatBuild)('at level all, SwiftFormat reports and fixes Swift block comments', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['swift'], { level: 'all' }),
        'Value.swift': SWIFT_DOCS_SOURCE,
    });
    const root = sandbox.path;
    using generationSession = await openSession(root);
    await writeEveryGeneratedFile(generationSession, openFiles(root));
    expect(await readFormatFindings(root, 1)).toStrictEqual(
        BLOCK_COMMENT_FINDINGS.map(([line, column, rule]) => ['Value.swift', line, column, rule]),
    );
    const corrected = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--only', 'swift/swiftformat', '--json', '--fix'],
        { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
    );
    expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
    expect(await readFormatFindings(root, 0)).toStrictEqual([]);
    expect(await readFile(join(root, 'Value.swift'), 'utf8')).toBe(FORMATTED_DOCS_SOURCE);
});

test.skipIf(!hasSwiftformatBuild)(
    'SwiftFormat reports inline block comments at their positions and keeps the swiftformat:disable comments',
    async () => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['swift'], { level: 'all' }),
            'Value.swift': SWIFT_INLINE_DOCS,
        });
        const root = sandbox.path;
        using generationSession = await openSession(root);
        await writeEveryGeneratedFile(generationSession, openFiles(root));
        const found = await readFormatFindings(root, 1);
        expect(found).toStrictEqual(INLINE_COMMENT_FINDINGS.map(([line, rule]) => ['Value.swift', line, 1, rule]));
        const corrected = await spawnCommand(
            [process.execPath, CLI_BIN, 'check', '--only', 'swift/swiftformat', '--json', '--fix'],
            { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
        );
        expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
        expect(await readFormatFindings(root, 0)).toStrictEqual([]);
        expect(await readFile(join(root, 'Value.swift'), 'utf8')).toBe(FORMATTED_INLINE_DOCS);
    },
);
