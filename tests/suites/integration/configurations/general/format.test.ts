import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { openSession } from '#cli/engine/session.ts';
import { CLI_BIN } from '#tests/setup/cli/commands.ts';
import { readFile, writeFile } from 'node:fs/promises';
import { runGitStep } from '#tests/setup/system/git.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { getManifestTarget } from '#tests/setup/cli/generated-files.ts';
import { writeSandboxChanges } from '#tests/setup/sandboxes/changes.ts';

import {
    YAML_SCOPE_FILES,
    YAML_SCOPE_TABLES,
    STAGED_FORMAT_PATHS,
    EDITORCONFIG_SAMPLES,
    STAGED_FORMAT_SOURCE,
} from '#tests/config/integration/languages.ts';

const STAGED_FORMAT_CHECK_ARGUMENTS = [
    'check',
    '--staged',
    '--only',
    'format/prettier',
    '--json',
    '--',
    'app/value.js',
] as const;

const installedSandbox = createSharedSandbox({
    configurations: ['format'],
    level: 'all',
    files: { 'package.json': '{"private":true}\n' },
});

test('editorconfig-checker leaves indentation to the formatter and checks line endings, the final newline, and trailing spaces', async () => {
    const root = installedSandbox().root;
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['format'], { level: 'all' }),
            'indented.txt': '\tcontent\n',
        },
    });

    const commandArguments = ['check', '--only', 'format/editorconfig-checker', '--json', '--'];
    const accepted = await spawnCommand([process.execPath, CLI_BIN, ...commandArguments, 'indented.txt'], {
        cwd: root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    expect(accepted.code, accepted.stdout + accepted.stderr).toBe(0);
    for (const { file, broken, corrected, lines } of EDITORCONFIG_SAMPLES) {
        await createFileTree(root, { [file]: broken });
        const rejectedOutput = await spawnCommand([process.execPath, CLI_BIN, ...commandArguments, file], {
            cwd: root,
            env: { ...GSPOT_ENVIRONMENT },
        });
        const rejected = { ...rejectedOutput, report: runReportSchema.parse(JSON.parse(rejectedOutput.stdout)) };
        expect(rejected.code, rejected.stdout + rejected.stderr).toBe(1);
        expect(rejected.report.checks).toMatchObject([{ check: 'format/editorconfig-checker', status: 'failed' }]);
        expect(rejected.report.checks[0]!.findings.map(({ file: path, line }) => ({ file: path, line }))).toStrictEqual(
            lines.map((line) => ({ file, line })),
        );
        await createFileTree(root, { [file]: corrected });
        const fixedOutput = await spawnCommand([process.execPath, CLI_BIN, ...commandArguments, file], {
            cwd: root,
            env: { ...GSPOT_ENVIRONMENT },
        });
        const fixed = { ...fixedOutput, report: runReportSchema.parse(JSON.parse(fixedOutput.stdout)) };
        expect(fixed.code, fixed.stdout + fixed.stderr).toBe(0);
        expect(fixed.report.checks).toMatchObject([
            { check: 'format/editorconfig-checker', status: 'passed', findings: [] },
        ]);
    }
});

test('check --staged formats with the staged Prettier config file after a later write changes it, and leaves the working files and the index unchanged', async () => {
    const root = installedSandbox().root;
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['format'], {
                tables: '[format]\nindent_width = 2\n',
                scopes: [{ path: 'app' }],
            }),
            [STAGED_FORMAT_PATHS.source]: 'export const value = {\n  value: {\n    active: true,\n  },\n};\n',
        },
    });
    const rootConfig = getManifestTarget('format', 'prettier.json');

    expect(existsSync(join(root, rootConfig))).toBe(true);
    expect(existsSync(join(root, STAGED_FORMAT_PATHS.scopeConfig))).toBe(false);
    await writeFile(join(root, STAGED_FORMAT_PATHS.source), STAGED_FORMAT_SOURCE.staged);
    runGitStep(root, ['add', '-A']);
    const index = runGitStep(root, ['write-tree']);
    const changed = await spawnCommand(
        [process.execPath, CLI_BIN, 'set', 'format.indent_width', '4', '--scope', 'app'],
        { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
    );
    expect(changed.code, changed.stdout + changed.stderr).toBe(0);
    using generationSession = await openSession(root);
    await writeEveryGeneratedFile(generationSession, openFileSystem(root));
    await writeFile(join(root, STAGED_FORMAT_PATHS.source), STAGED_FORMAT_SOURCE.working);
    expect(existsSync(join(root, STAGED_FORMAT_PATHS.scopeConfig))).toBe(false);
    const files = new Map<string, string>();
    for (const path of [STAGED_FORMAT_PATHS.source, rootConfig, 'gspot.toml']) {
        files.set(path, await readFile(join(root, path), 'utf8'));
    }
    const working = await spawnCommand(
        [process.execPath, CLI_BIN, ...STAGED_FORMAT_CHECK_ARGUMENTS.filter((argument) => argument !== '--staged')],
        { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
    );
    expect(working.code, working.stdout + working.stderr).toBe(0);
    const stagedOutput = await spawnCommand([process.execPath, CLI_BIN, ...STAGED_FORMAT_CHECK_ARGUMENTS], {
        cwd: root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    const staged = { ...stagedOutput, report: runReportSchema.parse(JSON.parse(stagedOutput.stdout)) };
    expect(staged.code, staged.stdout + staged.stderr).toBe(0);
    expect(staged.report.checks).toMatchObject([
        { check: 'format/prettier', scope: '', status: 'passed', fileCount: 1, findings: [] },
    ]);
    for (const [path, content] of files) expect(await readFile(join(root, path), 'utf8')).toBe(content);
    expect(runGitStep(root, ['write-tree'])).toBe(index);
});

test('Prettier keeps two-space YAML under a format override', async () => {
    const { root } = installedSandbox();
    await using _change = await writeSandboxChanges(installedSandbox(), {
        removed: ['package.json'],
        files: {
            'gspot.toml': buildSandboxSettings([], { tables: YAML_SCOPE_TABLES }),
            ...YAML_SCOPE_FILES,
        },
    });
    const formattedOutput = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--only', 'format/prettier', '--json'],
        { cwd: root, env: { ...GSPOT_ENVIRONMENT } },
    );
    const formatted = { ...formattedOutput, report: runReportSchema.parse(JSON.parse(formattedOutput.stdout)) };
    expect(formatted.code, formatted.stdout + formatted.stderr).toBe(0);
    expect(formatted.report.checks).toMatchObject([
        { check: 'format/prettier', scope: '', status: 'passed', findings: [] },
    ]);
});
