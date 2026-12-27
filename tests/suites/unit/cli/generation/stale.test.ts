import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { LEVELS } from '#cli/config/manifests.ts';
import { openSession } from '#cli/engine/session.ts';
import { readFile, writeFile } from 'node:fs/promises';
import { readTree } from '#tests/setup/system/files.ts';
import { MARKERS } from '#cli/config/parsers/formats.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { buildGeneratedFiles } from '#cli/generation/generate.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { listStaleLockfiles } from '#cli/tools/installers/projects.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { SWITCH_CASES, PROJECT_FILES } from '#tests/config/generation/configs.ts';

async function listStaleAgentsRows(root: string, change: (text: string) => string) {
    using generationSession = await openSession(root);
    await writeEveryGeneratedFile(generationSession, openFileSystem(root));
    const path = join(root, 'AGENTS.md');
    await writeFile(path, change(await readFile(path, 'utf8')));
    const session = await openSession(root);
    return CHECK_GENERATION.listStaleFiles(session, {}).filter((file) => file.path === 'AGENTS.md');
}

/**
Expect that, after one write, only the tool lockfiles are stale and a second write changes nothing.
*/
async function expectSettled(root: string): Promise<void> {
    const before = await readTree(root);
    const session = await openSession(root);
    const { files } = buildGeneratedFiles(session);
    expect(CHECK_GENERATION.listStaleFiles(session, {})).toStrictEqual(listStaleLockfiles(session, files));
    using generationSession = await openSession(root);
    const repeated = await writeEveryGeneratedFile(generationSession, openFileSystem(root));
    expect(repeated).toMatchObject({ written: [], updated: [], deleted: [] });
    expect(await readTree(root)).toStrictEqual(before);
}

test('changed managed keys are reported without a whole-file replacement', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['css']),
        'package.json': '{"stylelint":"authored"}\n',
        'source.css': 'a { opacity: 1; }\n',
    });
    const session = await openSession(sandbox.path);
    expect(CHECK_GENERATION.listStaleFiles(session, {}).filter((file) => file.path === 'package.json')).toStrictEqual([
        { path: 'package.json', kind: 'changed' },
    ]);
});

test('an up-to-date AGENTS.md block in a CRLF file is not stale', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { rules: true }),
        'AGENTS.md': '# Project\n\nAuthored text.\n',
    });
    expect(await listStaleAgentsRows(sandbox.path, (text) => text.replaceAll('\n', '\r\n'))).toStrictEqual([]);
});

test('a blank line after the block start marker is stale', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { rules: true }),
        'AGENTS.md': '# Project\n\nAuthored text.\n',
    });
    const { start } = MARKERS.markdown;
    expect(await listStaleAgentsRows(sandbox.path, (text) => text.replace(start, () => `${start}\n`))).toStrictEqual([
        { path: 'AGENTS.md', kind: 'changed' },
    ]);
});

test('an authored file at a generated path without the header is stale', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['format']),
        '.editorconfig': 'root = true\n',
    });
    const session = await openSession(sandbox.path);
    expect(CHECK_GENERATION.listStaleFiles(session, {}).filter((file) => file.path === '.editorconfig')).toStrictEqual([
        { path: '.editorconfig', kind: 'changed' },
    ]);
});

test.each([...LEVELS])('every configuration at level %s settles in one write', async (level) => {
    const names = readConfigurations()
        .values()
        .filter((configuration) => !configuration.always_selected)
        .map(({ name }) => name)
        .toArray();
    await using sandbox = await createGitSandbox({
        ...PROJECT_FILES,
        'gspot.toml': buildSandboxSettings(names, { level, rules: true }),
    });
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    await expectSettled(sandbox.path);
});

test.each(SWITCH_CASES)('turning $name on and off settles in one write', async ({ name, path }) => {
    await using sandbox = await createGitSandbox({ 'source.js': PROJECT_FILES['source.js'] });
    for (const enabled of [true, false]) {
        await writeFile(
            join(sandbox.path, 'gspot.toml'),
            buildSandboxSettings(['javascript'], {
                tables: `[${name}]\nenabled = ${String(enabled)}\n${name === 'ci' ? 'provider = "github"\n' : ''}`,
            }),
        );
        using generationSession = await openSession(sandbox.path);
        await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
        expect(existsSync(join(sandbox.path, path))).toBe(enabled);
        await expectSettled(sandbox.path);
    }
});
