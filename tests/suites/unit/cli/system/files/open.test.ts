import * as fs from 'node:fs';
import { join } from 'node:path';
import { testdir } from 'testdirs';
import { test, spyOn, expect } from 'bun:test';
import { link, stat, symlink } from 'node:fs/promises';
import type { GspotError } from '#cli/system/errors.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { REPLACEMENT_TEXT } from '#tests/config/system.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { isWindows } from '#tests/setup/system/platform.ts';
import { AUTHORED_TEXT } from '#tests/config/setup/sandboxes.ts';

test.skipIf(isWindows)(
    'the system path format keeps POSIX names the portable rules refuse, and reads a link as the link itself',
    async () => {
        await using sandbox = await testdir();
        const fileSystem = openFileSystem(sandbox.path);
        const path = 'folder/a\n"é:?.txt';
        const previous = { bytes: Buffer.from('inside'), mode: 0o640 };
        fileSystem.write(path, previous);
        expect(fileSystem.read(path)).toStrictEqual(previous);
        const link = { bytes: Buffer.from(path), mode: 0o777, isSymlink: true as const };
        await symlink(path, join(sandbox.path, 'linked'));
        expect(fileSystem.readKeepingLinks('linked')).toStrictEqual(link);
    },
);

test.each(['../outside', '/outside', 'nul\0suffix'])('system paths refuse the escape %j', async (path) => {
    await using sandbox = await testdir();
    const fileSystem = openFileSystem(sandbox.path);
    expect(() => {
        fileSystem.write(path, { bytes: Buffer.from('inside'), mode: 0o640 });
    }).toThrow(matchFields<GspotError>({ name: 'GspotError', code: 'filesystem' }));
});

test('deleteFolder refuses linked and outside parents and keeps folders that are not empty', async () => {
    await using sandbox = await testdir({ 'project/.keep': '', 'outside/kept/value': 'external' });

    const root = join(sandbox.path, 'project');
    await symlink('../outside', join(root, 'linked'));
    const fileSystem = openFileSystem(root);
    expect(() => {
        fileSystem.deleteFolder('linked/kept');
    }).toThrow(matchFields<GspotError>({ name: 'GspotError', code: 'filesystem' }));
    fileSystem.createPrivateFolder('cache/empty');
    fileSystem.deleteFolder('cache/empty');
    expect(fileSystem.readStats('cache/empty')).toBeUndefined();
    fileSystem.write('cache/kept/value', { bytes: Buffer.from('retained'), mode: 0o600 });
    expect(() => {
        fileSystem.deleteFolder('cache/kept');
    }).toThrow(matchFields<NodeJS.ErrnoException>({ code: 'ENOTEMPTY' }));
});

test.each(['writable', 'read-only'])(
    'a refused replacement keeps the %s file and reports the cause',
    async (access) => {
        await using sandbox = await testdir();
        const fileSystem = openFileSystem(sandbox.path);
        const previous = { bytes: Buffer.from(AUTHORED_TEXT), mode: access === 'read-only' ? 0o444 : 0o666 };
        fileSystem.write('settings.json', previous);
        const denied = Object.assign(new Error('Permission denied'), { code: 'EACCES' });
        using _rename = spyOn(fs, 'renameSync').mockImplementation(() => {
            throw denied;
        });
        expect(() => {
            fileSystem.write('settings.json', { bytes: Buffer.from(REPLACEMENT_TEXT), mode: 0o666 });
        }).toThrow(matchFields<GspotError>({ name: 'GspotError', code: 'filesystem', cause: denied }));
        expect(fileSystem.read('settings.json')).toStrictEqual(previous);
        expect(fileSystem.list('')).toStrictEqual(['settings.json']);
    },
);

test('write and remove keep the file modes of a read-only file and its replacement', async () => {
    await using sandbox = await testdir();
    const fileSystem = openFileSystem(sandbox.path);
    const previous = { bytes: Buffer.from([0, 255, 10]), mode: 0o444 };
    const replacement = { bytes: Buffer.from('replacement'), mode: 0o666 };
    fileSystem.write('config/input', previous);
    expect(fileSystem.read('config/input')).toStrictEqual(previous);
    fileSystem.write('config/input', replacement);
    expect(fileSystem.read('config/input')).toStrictEqual(replacement);
    fileSystem.write('config/input', previous);
    expect(fileSystem.read('config/input')).toStrictEqual(previous);
    fileSystem.deleteFile('config/input');
    expect(fileSystem.read('config/input')).toBeUndefined();
});

test.skipIf(isWindows)('a linked parent folder refuses writes and removals of a file outside the folder', async () => {
    await using sandbox = await testdir({ 'project/.keep': '', 'outside/sentinel': 'authored\n' });
    const outside = join(sandbox.path, 'outside');
    const project = join(sandbox.path, 'project');
    await symlink(outside, join(project, 'escape'));
    const fileSystem = openFileSystem(project);
    const refusal = 'A parent of escape/sentinel is a link or is not a folder. Choose a folder without links.';
    expect(() => {
        fileSystem.write('escape/sentinel', { bytes: Buffer.from('lost'), mode: 0o600 });
    }).toThrow(refusal);
    expect(() => {
        fileSystem.deleteFile('escape/sentinel');
    }).toThrow(refusal);
});

test.skipIf(isWindows)('writing and removing a linked file replace the link and keep the file it names', async () => {
    await using sandbox = await testdir({ 'project/.keep': '', 'outside/sentinel': 'authored\n' });
    const project = join(sandbox.path, 'project');
    await symlink(join(sandbox.path, 'outside/sentinel'), join(project, 'linked'));
    const fileSystem = openFileSystem(project);
    const written = { bytes: Buffer.from('lost'), mode: 0o600 };
    fileSystem.write('linked', written);
    expect(fileSystem.readKeepingLinks('linked')).toStrictEqual(written);
    fileSystem.deleteFile('linked');
    expect(fileSystem.readStats('linked')).toBeUndefined();
});

test.skipIf(isWindows)('createPrivateFolder sets the folder mode', async () => {
    await using sandbox = await testdir();
    const fileSystem = openFileSystem(sandbox.path);
    fileSystem.createPrivateFolder('cache/private');
    const attributes = await stat(join(sandbox.path, 'cache/private'));
    expect(attributes.mode & 0o777).toBe(0o700);
});

test('replacing a read-only hard link keeps the peer bytes and mode', async () => {
    await using sandbox = await testdir();
    const fileSystem = openFileSystem(sandbox.path);
    const previous = { bytes: Buffer.from(AUTHORED_TEXT), mode: 0o444 };
    const replacement = { bytes: Buffer.from(REPLACEMENT_TEXT), mode: 0o666 };
    fileSystem.write('peer.txt', previous);
    await link(join(sandbox.path, 'peer.txt'), join(sandbox.path, 'chosen.txt'));
    fileSystem.write('chosen.txt', replacement);
    expect(fileSystem.read('chosen.txt')).toStrictEqual(replacement);
    expect(fileSystem.read('peer.txt')).toStrictEqual(previous);
    expect(fileSystem.list('')).toStrictEqual(['chosen.txt', 'peer.txt']);
});
