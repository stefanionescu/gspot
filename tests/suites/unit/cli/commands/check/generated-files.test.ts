import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { GSPOT_FOLDER } from '#cli/config/system.ts';
import { openSession } from '#cli/engine/session.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { readTree } from '#tests/setup/system/files.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { isWindows } from '#tests/setup/system/platform.ts';
import { INSTALL_HELP } from '#cli/config/tools/programs.ts';
import { buildToolLockfiles } from '#tests/setup/cli/tools.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { runGspot, listFindingRows } from '#tests/setup/cli/commands.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { getSandboxConfigPath } from '#tests/setup/cli/generated-files.ts';
import { stat, chmod, readFile, writeFile, appendFile } from 'node:fs/promises';

const GENERATED_FILES_CHECK = ['check', '--only', 'gspot/generated-files', '--json'] as const;

/**
Build a sandbox with one import rule, its generated files, and fresh tool lockfiles, so that `gspot/generated-files`
reports nothing. Pass a record to write a further import rule by hand, which leaves the generated ESLint config stale.
*/
async function createRuledSandbox(record?: string) {
    const sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript'], {
            level: 'all',
            tables: '[[import_rule]]\nname = "core"\npaths = ["src/core/**"]\n',
        }),
        'package.json': '{"private":true,"type":"module","packageManager":"bun@1.4.2"}\n',
        'src/core/value.js': 'export const value = 1;\n',
        'src/features/total.js': 'export const total = 2;\n',
    });
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    const session = await openSession(sandbox.path);
    await createFileTree(sandbox.path, buildToolLockfiles(session.toolConfigurations));
    using regenerationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(regenerationSession, openFileSystem(sandbox.path));
    if (record !== undefined) await appendFile(join(sandbox.path, 'gspot.toml'), record);
    return sandbox;
}

test.skipIf(isWindows)(
    'generated-files shows a mode-only difference under verbose without changing the file',
    async () => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['format']),
            'source.txt': 'authored text\n',
        });
        using session = await openSession(sandbox.path);
        await writeEveryGeneratedFile(session, openFileSystem(sandbox.path));
        const path = join(sandbox.path, '.editorconfig');
        await chmod(path, 0o600);
        const output = await runGspot(sandbox.path, [
            'check',
            '--only',
            'gspot/generated-files',
            '--verbose',
            '--json',
        ]);
        const checked = { ...output, report: runReportSchema.parse(JSON.parse(output.stdout)) };
        expect(checked.code).toBe(1);
        expect(
            checked.report.checks.flatMap(({ findings }) => findings).find(({ file }) => file === '.editorconfig'),
        ).toMatchObject({ rule: 'changed', diff: 'old mode 600\nnew mode 644\n' });
        const { mode } = await stat(path);
        expect(mode & 0o777).toBe(0o600);
    },
);

test('generated-files adds repeatable diffs only under verbose and never executes the edited config', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript'], { level: 'all' }),
        'entry.js': 'export const value = 1;\n',
    });
    using session = await openSession(sandbox.path);
    await writeEveryGeneratedFile(session, openFileSystem(sandbox.path));
    const path = getSandboxConfigPath(await openSession(sandbox.path), 'eslint');
    const authored = 'throw new Error("The check executed authored configuration.");\n';
    await chmod(join(sandbox.path, path), 0o644);
    await writeFile(join(sandbox.path, path), authored);
    const conciseOutput = await runGspot(sandbox.path, ['check', '--only', 'gspot/generated-files', '--json']);
    const concise = { ...conciseOutput, report: runReportSchema.parse(JSON.parse(conciseOutput.stdout)) };
    expect(concise.code).toBe(1);
    const finding = concise.report.checks.flatMap(({ findings }) => findings).find(({ file }) => file === path);
    expect(finding).toMatchObject({ file: path, rule: 'changed' });
    expect(finding).not.toHaveProperty('diff');
    const firstOutput = await runGspot(sandbox.path, [
        'check',
        '--only',
        'gspot/generated-files',
        '--verbose',
        '--json',
    ]);
    const first = { ...firstOutput, report: runReportSchema.parse(JSON.parse(firstOutput.stdout)) };
    const changed = first.report.checks.flatMap(({ findings }) => findings).find(({ file }) => file === path);
    expect(changed?.diff).toContain(`-${authored.trimEnd()}`);
    const repeatedOutput = await runGspot(sandbox.path, [
        'check',
        '--only',
        'gspot/generated-files',
        '--verbose',
        '--json',
    ]);
    const repeated = { ...repeatedOutput, report: runReportSchema.parse(JSON.parse(repeatedOutput.stdout)) };
    expect(repeated.report.checks.flatMap(({ findings }) => findings).find(({ file }) => file === path)).toStrictEqual(
        changed,
    );
    const human = await runGspot(sandbox.path, ['check', '--only', 'gspot/generated-files', '--verbose']);
    expect(human.stdout).toContain(`    --- a/${path}\ton disk`);
    expect(human.stdout).toContain(`    -${authored.trimEnd()}`);
});

test('generated-files reports an edit inside a managed block with the diff of the block', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash'], { rules: true }),
        'entry.sh': 'echo example\n',
    });
    using session = await openSession(sandbox.path);
    await writeEveryGeneratedFile(session, openFileSystem(sandbox.path));
    const path = join(sandbox.path, 'AGENTS.md');
    const text = await readFile(path, 'utf8');
    await writeFile(
        path,
        text.replace('<!-- <<< gspot managed <<< -->', 'Edited inside.\n<!-- <<< gspot managed <<< -->'),
    );
    const before = await readTree(sandbox.path);
    const output = await runGspot(sandbox.path, ['check', '--only', 'gspot/generated-files', '--verbose', '--json']);
    const checked = { ...output, report: runReportSchema.parse(JSON.parse(output.stdout)) };
    expect(checked.code).toBe(1);
    expect(
        checked.report.checks.flatMap(({ findings }) => findings).find(({ file }) => file === 'AGENTS.md'),
    ).toMatchObject({ rule: 'changed', diff: expect.stringContaining('-Edited inside.') as string });
    expect(await readTree(sandbox.path)).toStrictEqual(before);
});

test('check --fix rewrites the generated files after a hand-edited import rule', async () => {
    await using sandbox = await createRuledSandbox(
        '\n[[import_rule]]\nname = "features"\npaths = ["src/features/**"]\n',
    );
    const eslint = getSandboxConfigPath(await openSession(sandbox.path), 'eslint');

    const fixedOutput = await runGspot(sandbox.path, [...GENERATED_FILES_CHECK, '--fix']);
    const fixed = { ...fixedOutput, report: runReportSchema.parse(JSON.parse(fixedOutput.stdout)) };

    expect({ code: fixed.code, fixes: fixed.report.fixes, findings: listFindingRows(fixed.report) }).toStrictEqual({
        code: 0,
        fixes: {
            results: [{ check: 'gspot/generated-files', status: 'changed', changed: [eslint, GSPOT_PATHS.outputs] }],
            changed: [eslint, GSPOT_PATHS.outputs],
            broken: [],
            conflicted: [],
        },
        findings: [],
    });
    expect(await readFile(join(sandbox.path, eslint), 'utf8')).toContain('src/features/**');
    using session = await openSession(sandbox.path);
    const { written, updated, deleted } = await writeEveryGeneratedFile(session, openFileSystem(sandbox.path));
    expect({ written, updated, deleted }).toStrictEqual({ written: [], updated: [], deleted: [] });
    const checkedOutput = await runGspot(sandbox.path, GENERATED_FILES_CHECK);
    const checked = { ...checkedOutput, report: runReportSchema.parse(JSON.parse(checkedOutput.stdout)) };
    expect({ code: checked.code, findings: listFindingRows(checked.report) }).toStrictEqual({ code: 0, findings: [] });
});

test('a plain check reports the stale generated file as fixable and leaves every file byte for byte', async () => {
    await using sandbox = await createRuledSandbox(
        '\n[[import_rule]]\nname = "features"\npaths = ["src/features/**"]\n',
    );
    const eslint = getSandboxConfigPath(await openSession(sandbox.path), 'eslint');
    const before = await readTree(sandbox.path);

    const output = await runGspot(sandbox.path, GENERATED_FILES_CHECK);
    const checked = { ...output, report: runReportSchema.parse(JSON.parse(output.stdout)) };

    expect(checked.code).toBe(1);
    expect(
        checked.report.checks
            .flatMap(({ findings }) => findings)
            .map(({ file, rule, fixable }) => ({ file, rule, fixable })),
    ).toStrictEqual([eslint, GSPOT_PATHS.outputs].map((file) => ({ file, rule: 'changed', fixable: true })));
    expect(checked.report.fixes).toBeNull();
    expect(await readTree(sandbox.path)).toStrictEqual(before);
});

test('check --fix leaves a stale tool lockfile to gspot install', async () => {
    await using sandbox = await createRuledSandbox();
    const lockfile = `${GSPOT_FOLDER}/bun.lock`;
    await writeFile(join(sandbox.path, lockfile), '{}\n');
    const before = await readTree(sandbox.path);

    const output = await runGspot(sandbox.path, [...GENERATED_FILES_CHECK, '--fix']);
    const fixed = { ...output, report: runReportSchema.parse(JSON.parse(output.stdout)) };

    expect(fixed.code).toBe(1);
    expect(
        fixed.report.checks
            .flatMap(({ findings }) => findings)
            .map(({ file, rule, help, fixable }) => ({ file, rule, help, fixable })),
    ).toStrictEqual([{ file: lockfile, rule: 'changed', help: INSTALL_HELP, fixable: false }]);
    expect(await readTree(sandbox.path)).toStrictEqual(before);
});
