import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { readFile, writeFile } from 'node:fs/promises';
import { openFileSystem } from '#cli/system/files/open.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { readGitSetting } from '#cli/repository/git/run.ts';
import { listInstallNotes } from '#cli/generation/report.ts';
import { formatHeader } from '#cli/generation/builders/header.ts';
import { buildGeneratedFiles } from '#cli/generation/generate.ts';
import { HOOKS_SETTINGS } from '#tests/config/setup/sandboxes.ts';
import { commitAll, runGitStep } from '#tests/setup/system/git.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { HOOKS_CHANGED_NOTE } from '#cli/config/generation/files.ts';
import { listStaleLockfiles } from '#cli/tools/installers/projects.ts';
import { writeSandboxFiles } from '#tests/setup/cli/generated-files.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { writeGeneratedFiles, writeEveryGeneratedFile } from '#cli/generation/write.ts';

import {
    NATIVE_PACKAGE_JSON,
    PRESERVED_MISE_LOCKFILE,
    STYLELINT_PROJECT_FILES,
    EDITED_STYLELINT_PACKAGE,
} from '#tests/config/generation/configs.ts';

test('removing css drops its managed stylelint field and keeps authored fields byte for byte', async () => {
    const scopes = [{ path: 'app' }, { path: 'app/child' }, { path: 'other' }];
    await using sandbox = await createGitSandbox({
        ...STYLELINT_PROJECT_FILES,
        'gspot.toml': buildSandboxSettings(['css'], { level: 'all', rules: true, scopes }),
    });
    using selected = await openSession(sandbox.path);
    const fields = buildGeneratedFiles(selected);
    expect(fields.managedKeys).toStrictEqual([
        { path: 'package.json', keys: [{ keyPath: ['stylelint'], value: { extends: './.stylelintrc.yml' } }] },
        {
            path: 'app/child/package.json',
            keys: [{ keyPath: ['stylelint'], value: { extends: '../../.gspot/configurations/css/stylelint.json' } }],
        },
        {
            path: 'app/package.json',
            keys: [{ keyPath: ['stylelint'], value: { extends: '../.gspot/configurations/css/stylelint.json' } }],
        },
        {
            path: 'other/package.json',
            keys: [{ keyPath: ['stylelint'], value: { extends: '../.gspot/configurations/css/stylelint.json' } }],
        },
    ]);
    await writeGeneratedFiles(selected, fields, openFileSystem(sandbox.path));
    expect(await readFile(join(sandbox.path, 'plain/package.json'), 'utf8')).toBe(
        STYLELINT_PROJECT_FILES['plain/package.json'],
    );
    for (const { path, keys } of fields.managedKeys) {
        const installed: unknown = JSON.parse(await readFile(join(sandbox.path, path), 'utf8'));
        expect(installed, path).toMatchObject({ stylelint: keys[0]!.value });
    }
    await writeFile(join(sandbox.path, 'app/package.json'), EDITED_STYLELINT_PACKAGE);
    await writeFile(join(sandbox.path, 'gspot.toml'), buildSandboxSettings([], { level: 'all', rules: true }));
    using session = await openSession(sandbox.path);
    const generated = buildGeneratedFiles(session);
    expect(generated.managedKeys).toStrictEqual([
        { path: 'package.json', keys: [{ keyPath: ['stylelint'], value: undefined }] },
        { path: 'app/child/package.json', keys: [{ keyPath: ['stylelint'], value: undefined }] },
        { path: 'other/package.json', keys: [{ keyPath: ['stylelint'], value: undefined }] },
    ]);
    await writeGeneratedFiles(session, generated, openFileSystem(sandbox.path));
    const expected = {
        ...STYLELINT_PROJECT_FILES,
        'package.json': NATIVE_PACKAGE_JSON,
        'other/package.json': NATIVE_PACKAGE_JSON,
        'app/child/package.json': NATIVE_PACKAGE_JSON,
        'app/package.json': EDITED_STYLELINT_PACKAGE,
    };
    for (const [path, source] of Object.entries(expected))
        expect(await readFile(join(sandbox.path, path), 'utf8'), path).toBe(source);
    using settled = await openSession(sandbox.path);
    const { files } = buildGeneratedFiles(settled);
    expect(CHECK_GENERATION.listStaleFiles(settled, {})).toStrictEqual(listStaleLockfiles(settled, files));
});

test('writing a mise project preserves its lockfile and asks for an install after a changed hook', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { tables: '[hooks]\nenabled = true\n' }),
        '.gspot/mise.lock': PRESERVED_MISE_LOCKFILE,
    });
    using session = await openSession(sandbox.path);
    const fileSystem = openFileSystem(sandbox.path);
    const output = {
        files: [
            { path: '.gspot/mise.toml', content: '[tools]\n' },
            { path: '.gspot/hooks/pre-commit', content: '#!/bin/sh\nexit 0\n', executable: true },
        ],
        blocks: [],
        managedKeys: [],
    };
    const report = await writeGeneratedFiles(session, output, fileSystem);
    expect(await readFile(join(sandbox.path, '.gspot/mise.lock'), 'utf8')).toBe(PRESERVED_MISE_LOCKFILE);
    expect(await listInstallNotes(session, output, report)).toContain(HOOKS_CHANGED_NOTE);
    runGitStep(sandbox.path, ['config', 'core.hooksPath', '.gspot/hooks']);
    output.files[1]!.content = '#!/bin/sh\nexit 1\n';
    using configured = await openSession(sandbox.path);
    const changed = await writeGeneratedFiles(configured, output, fileSystem);
    expect(changed.written).toContain('.gspot/hooks/pre-commit');
    expect(await listInstallNotes(configured, output, changed)).not.toContain(HOOKS_CHANGED_NOTE);
});

test('at level basic, gspot removes the Vale configuration and the installed style packages', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['prose']),
        'guide.md': '# Guide\n',
        '.gspot/vale/Google/Heading.yml': 'extends: existence\n',
    });
    using session = await openSession(sandbox.path);
    const fileSystem = openFileSystem(sandbox.path);
    await writeGeneratedFiles(session, buildGeneratedFiles(session), fileSystem);
    expect(existsSync(join(sandbox.path, '.gspot/vale'))).toBe(false);
});

test('writing the generated files preserves a copied header example and removes an obsolete scoped pointer file', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['markdown'], { scopes: [{ path: 'docs', configurations: [] }] }),
        'examples/.editorconfig': `${formatHeader('.editorconfig')}root = true\n`,
        'docs/.markdownlint.jsonc': `${formatHeader('.markdownlint.jsonc')}{"extends":"../.markdownlint.jsonc"}\n`,
        'README.md': '# Root\n',
        'docs/README.md': '# Docs\n',
    });
    commitAll(sandbox.path);
    const before = await readFile(join(sandbox.path, 'examples/.editorconfig'));
    using session = await openSession(sandbox.path);
    const fileSystem = openFileSystem(sandbox.path);
    const report = await writeGeneratedFiles(session, buildGeneratedFiles(session), fileSystem);
    expect(await readFile(join(sandbox.path, 'examples/.editorconfig'))).toStrictEqual(before);
    expect(report.deleted).toContain('docs/.markdownlint.jsonc');
    expect(existsSync(join(sandbox.path, 'docs/.markdownlint.jsonc'))).toBe(false);
});

test('turning hooks off removes .gspot/hooks and unsets core.hooksPath at once', async () => {
    const settings = buildSandboxSettings([], { tables: HOOKS_SETTINGS });
    await using sandbox = await createGitSandbox({ 'gspot.toml': settings });
    await writeSandboxFiles(sandbox.path);
    runGitStep(sandbox.path, ['config', 'core.hooksPath', GSPOT_PATHS.hooks]);
    await writeFile(join(sandbox.path, 'gspot.toml'), settings.replace('enabled = true', 'enabled = false'));
    using hooksOffSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(hooksOffSession, openFileSystem(sandbox.path));
    expect(existsSync(join(sandbox.path, GSPOT_PATHS.hooks, 'pre-commit'))).toBe(false);
    expect(await readGitSetting(sandbox.path, 'core.hooksPath')).toBeUndefined();
});

test('switching the level and back writes the same files', async () => {
    await using sandbox = await createGitSandbox({});
    await writeFile(join(sandbox.path, 'source.js'), 'export const value = 1;\n');
    const outputs: Array<Array<{ path: string; content: string }>> = [];
    for (const level of ['basic', 'all', 'basic'] as const) {
        const settings = buildSandboxSettings(['javascript'], { rules: true, level });
        await writeFile(join(sandbox.path, 'gspot.toml'), settings);
        using session = await openSession(sandbox.path);
        const output = buildGeneratedFiles(session);
        const fileSystem = openFileSystem(sandbox.path);
        await writeGeneratedFiles(session, output, fileSystem);
        outputs.push(output.files.map(({ path, content }) => ({ path, content })));
    }
    expect(outputs[1]).not.toStrictEqual(outputs[0]);
    expect(outputs[2]).toStrictEqual(outputs[0]);
});

test.each(['original', 'edited', 'authored'])(
    'a retired scope pointer is removed only with its original content (%s)',
    async (kind) => {
        const configurations = ['markdown'];
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings([], { scopes: [{ path: 'old', configurations }] }),
            'old/README.md': '# Original\n',
            'new/README.md': '# New\n',
        });
        const fileSystem = openFileSystem(sandbox.path);
        using initial = await openSession(sandbox.path);
        const first = await writeEveryGeneratedFile(initial, fileSystem);
        const path = 'old/.markdownlint.jsonc';
        expect(first.written).toContain(path);
        commitAll(sandbox.path);
        const generated = await readFile(join(sandbox.path, path), 'utf8');
        const replacement = kind === 'authored' ? '{}\n' : `${generated}// keep\n`;
        if (kind !== 'original') await writeFile(join(sandbox.path, path), replacement);
        await writeFile(
            join(sandbox.path, 'gspot.toml'),
            buildSandboxSettings([], { scopes: [{ path: 'new', configurations }] }),
        );
        using next = await openSession(sandbox.path);
        const moved = 'new/.markdownlint.jsonc';
        const [result] = await Promise.allSettled([writeEveryGeneratedFile(next, fileSystem)]);
        const isUnchanged = kind === 'original';
        expect(result).toMatchObject(
            isUnchanged
                ? {
                      status: 'fulfilled',
                      value: {
                          deleted: expect.arrayContaining([path]) as string[],
                          written: expect.arrayContaining([moved]) as string[],
                      },
                  }
                : { status: 'rejected', reason: { message: expect.stringContaining(path) as string } },
        );
        const previous = join(sandbox.path, path);
        expect(existsSync(previous) ? await readFile(previous, 'utf8') : undefined).toBe(
            isUnchanged ? undefined : replacement,
        );
        expect(existsSync(join(sandbox.path, moved))).toBe(isUnchanged);
    },
);
