import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { GspotError } from '#cli/system/errors.ts';
import { testdir, createFileTree } from 'testdirs';
import { GSPOT_FOLDER } from '#cli/config/system.ts';
import { GSPOT_CHECK } from '#cli/config/manifests.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { isWindows } from '#tests/setup/system/platform.ts';
import { parse as parseToml } from '@decimalturn/toml-patch';
import { stat, chmod, unlink, readFile, writeFile } from 'node:fs/promises';
import { STYLELINT_PACKAGE_JSON } from '#tests/config/setup/configurations.ts';
import { AUTHORED_EDIT, UNCLOSED_TABLE, TWO_SPACE_JSON_KEY } from '#tests/config/repository/files.ts';

import {
    planBlock,
    writePlans,
    planRemovals,
    planManagedKeys,
    planReplacements,
} from '#cli/repository/files/writes.ts';

const AUTHORED_REFUSAL = expect.objectContaining({
    name: 'GspotError',
    code: 'writing',
    message: expect.stringContaining('authored.txt') as string,
}) as GspotError;

test('managed JSON keys survive reopening and updates and keep other bytes and the mode', async () => {
    await using sandbox = await testdir();
    const path = 'package.json';
    const previous = STYLELINT_PACKAGE_JSON.replaceAll('\n', '\r\n');
    await createFileTree(sandbox.path, { [path]: previous });
    await chmod(join(sandbox.path, path), 0o640);
    const changes = [{ keyPath: ['stylelint'], value: { extends: './.stylelintrc.yml' } }];
    const firstFileSystem = openFileSystem(sandbox.path);
    writePlans(firstFileSystem, [planManagedKeys(firstFileSystem, path, changes)]);
    expect(planManagedKeys(firstFileSystem, path, changes).status).toBe('unchanged');
    const installed = firstFileSystem.read(path)!.bytes.toString('utf8');
    expect(installed).toBe(
        previous.replace('{"rules":{"property-no-unknown":null}}', '{\r\n    "extends": "./.stylelintrc.yml"\r\n  }'),
    );
    await writeFile(join(sandbox.path, path), installed.replace('native-project', 'edited-project'));
    const fileSystem = openFileSystem(sandbox.path);
    writePlans(fileSystem, [
        planManagedKeys(fileSystem, path, [{ keyPath: ['stylelint'], value: { extends: './next.json' } }]),
    ]);
    expect(planManagedKeys(fileSystem, path, changes).status).toBe('changed');
    expect(await readFile(join(sandbox.path, path), 'utf8')).toBe(
        previous
            .replace('native-project', 'edited-project')
            .replace('{"rules":{"property-no-unknown":null}}', '{\r\n    "extends": "./next.json"\r\n  }'),
    );
    const metadata = await stat(join(sandbox.path, path));
    expect(metadata.mode & 0o777).toBe(isWindows ? 0o666 : 0o640);
});

test('tool.jsonc key edits keep comments, containers and array order', async () => {
    const path = 'tool.jsonc';
    await using sandbox = await testdir();
    const previous = '// Keep this comment.\n{ "kept": {}, "entries": [0, false, ""], }\n';
    await createFileTree(sandbox.path, { [path]: previous });
    const fileSystem = openFileSystem(sandbox.path);
    const fields = [
        { keyPath: ['created', 'nested', 'owned'], value: 0 },
        { keyPath: ['kept', 'owned'], value: false },
    ];
    writePlans(fileSystem, [planManagedKeys(fileSystem, path, fields)]);
    expect(planManagedKeys(fileSystem, path, fields).status).toBe('unchanged');
    const written = `// Keep this comment.
{
  "kept": {
    "owned": false
  },
  "entries": [
    0,
    false,
    ""
  ],
  "created": {
    "nested": {
      "owned": 0
    }
  },
}
`;
    expect(fileSystem.read(path)!.bytes.toString('utf8')).toBe(written);
});

test('a managed key that a two-space JSON file lacks goes on its own line at that indent', async () => {
    await using sandbox = await testdir();
    const { path, text, written } = TWO_SPACE_JSON_KEY;
    await createFileTree(sandbox.path, { [path]: text });
    const fileSystem = openFileSystem(sandbox.path);
    writePlans(fileSystem, [
        planManagedKeys(fileSystem, path, [{ keyPath: ['stylelint'], value: { extends: './.stylelintrc.yml' } }]),
    ]);
    expect(fileSystem.read(path)!.bytes.toString('utf8')).toBe(written);
});

test('managed TOML keys refuse a malformed file, create missing tables, and write back an edited managed value', async () => {
    await using sandbox = await testdir({ 'broken.toml': UNCLOSED_TABLE });

    const fileSystem = openFileSystem(sandbox.path);
    const changes = [{ keyPath: ['tasks', 'gspot:check', 'run'], value: GSPOT_CHECK }];
    expect(() => planManagedKeys(fileSystem, 'broken.toml', changes)).toThrow(
        expect.objectContaining({
            name: 'GspotError',
            code: 'parse',
            message: expect.stringContaining('broken.toml') as string,
        }) as GspotError,
    );
    expect(await readFile(join(sandbox.path, 'broken.toml'), 'utf8')).toBe(UNCLOSED_TABLE);
    writePlans(fileSystem, [planManagedKeys(fileSystem, 'mise.toml', changes)]);
    const installed = await readFile(join(sandbox.path, 'mise.toml'), 'utf8');
    expect(parseToml(installed)).toStrictEqual({ tasks: { 'gspot:check': { run: GSPOT_CHECK } } });
    await writeFile(join(sandbox.path, 'mise.toml'), installed.replace(GSPOT_CHECK, 'authored check'));
    writePlans(fileSystem, [planManagedKeys(fileSystem, 'mise.toml', changes)]);
    expect(await readFile(join(sandbox.path, 'mise.toml'), 'utf8')).toBe(installed);
});

test('a managed TOML key update keeps the edits next to it', async () => {
    await using sandbox = await testdir();
    const previous = '# Keep this comment.\nextends = "./authored.json"\n[compilerOptions]\nstrict = false\n';
    await createFileTree(sandbox.path, { 'compiler.toml': previous });
    const firstFileSystem = openFileSystem(sandbox.path);
    writePlans(firstFileSystem, [
        planManagedKeys(firstFileSystem, 'compiler.toml', [{ keyPath: ['extends'], value: './.gspot/first.json' }]),
    ]);
    const installed = firstFileSystem.read('compiler.toml')!.bytes.toString('utf8');
    const edited = installed.replace('strict = false', 'strict = true');
    await writeFile(join(sandbox.path, 'compiler.toml'), edited);
    writePlans(firstFileSystem, [
        planManagedKeys(firstFileSystem, 'compiler.toml', [{ keyPath: ['extends'], value: './.gspot/second.json' }]),
    ]);
    expect(firstFileSystem.read('compiler.toml')!.bytes.toString('utf8')).toBe(
        edited.replace('./.gspot/first.json', './.gspot/second.json'),
    );
});

test('setting a TOML key to the value it holds keeps the bytes and mode', async () => {
    await using sandbox = await testdir();
    const content = 'authored = true\n[scripts]\ncheck = "gspot check"\n';
    await createFileTree(sandbox.path, { 'package.toml': content });
    await chmod(join(sandbox.path, 'package.toml'), 0o640);
    const fileSystem = openFileSystem(sandbox.path);
    writePlans(fileSystem, [
        planManagedKeys(fileSystem, 'package.toml', [{ keyPath: ['scripts', 'check'], value: GSPOT_CHECK }]),
    ]);
    expect(await readFile(join(sandbox.path, 'package.toml'), 'utf8')).toBe(content);
    const metadata = await stat(join(sandbox.path, 'package.toml'));
    expect(metadata.mode & 0o777).toBe(isWindows ? 0o666 : 0o640);
});

test('managed block updates and removal keep your text around the block', async () => {
    await using sandbox = await testdir();
    const previous = '# Authored\r\n\r\nKeep these trailing lines.\r\n\r\n';
    await createFileTree(sandbox.path, { 'AGENTS.md': previous });
    const prefix = 'Additional instructions.\n';
    const suffix = '\nLater authored instructions.\n';
    const firstFileSystem = openFileSystem(sandbox.path);
    writePlans(firstFileSystem, [planBlock(firstFileSystem, 'AGENTS.md', 'first instructions')]);
    const installed = firstFileSystem.read('AGENTS.md')!.bytes.toString('utf8');
    expect(installed).toBe(
        `${previous}\r\n<!-- >>> gspot managed >>> -->\r\n\r\nfirst instructions\r\n\r\n<!-- <<< gspot managed <<< -->\r\n`,
    );
    await writeFile(join(sandbox.path, 'AGENTS.md'), prefix + installed + suffix);
    writePlans(firstFileSystem, [planBlock(firstFileSystem, 'AGENTS.md', 'updated instructions')]);
    expect(firstFileSystem.read('AGENTS.md')!.bytes.toString('utf8')).toBe(
        `${prefix}${previous}\r\n<!-- >>> gspot managed >>> -->\n\nupdated instructions\n\n<!-- <<< gspot managed <<< -->\n${suffix}`,
    );
    const fileSystem = openFileSystem(sandbox.path);
    writePlans(fileSystem, planRemovals(fileSystem, ['AGENTS.md']));
    expect(fileSystem.read('AGENTS.md')!.bytes.toString('utf8')).toBe(prefix + previous + suffix);
});

test('removing the only block deletes the file', async () => {
    await using sandbox = await testdir({ 'AGENTS.md': '' });

    const fileSystem = openFileSystem(sandbox.path);

    writePlans(fileSystem, [planBlock(fileSystem, 'AGENTS.md', 'instructions')]);
    writePlans(fileSystem, planRemovals(fileSystem, ['AGENTS.md']));
    expect(fileSystem.read('AGENTS.md')).toBeUndefined();
});

test('a batch writes binary bytes, and a removal plan deletes one file and keeps the other', async () => {
    await using sandbox = await testdir();
    const fileSystem = openFileSystem(sandbox.path);
    const first = Buffer.from([0, 255, 10]);
    const second = Buffer.from([255, 0, 13]);
    writePlans(
        fileSystem,
        planReplacements(fileSystem, [
            { path: `${GSPOT_FOLDER}/first.bin`, next: { bytes: first, mode: 0o644 } },
            { path: `${GSPOT_FOLDER}/second.bin`, next: { bytes: second, mode: 0o644 } },
        ]),
    );
    expect(await readFile(join(sandbox.path, `${GSPOT_FOLDER}/first.bin`))).toStrictEqual(first);
    expect(await readFile(join(sandbox.path, `${GSPOT_FOLDER}/second.bin`))).toStrictEqual(second);
    writePlans(fileSystem, [{ path: `${GSPOT_FOLDER}/first.bin`, status: 'changed' }]);
    expect(fileSystem.readStats(`${GSPOT_FOLDER}/first.bin`)).toBeUndefined();
    expect(await readFile(join(sandbox.path, `${GSPOT_FOLDER}/second.bin`))).toStrictEqual(second);
});

test('a file gspot does not own refuses the whole batch and leaves every file as it was', async () => {
    await using sandbox = await testdir({ [`${GSPOT_FOLDER}/owned.txt`]: 'original', 'authored.txt': 'keep authored' });

    const fileSystem = openFileSystem(sandbox.path);

    writePlans(
        fileSystem,
        planReplacements(fileSystem, [
            {
                path: `${GSPOT_FOLDER}/owned.txt`,
                next: { bytes: Buffer.from('installed'), mode: 0o644 },
                previous: fileSystem.read(`${GSPOT_FOLDER}/owned.txt`),
            },
        ]),
    );
    const plans = planReplacements(
        fileSystem,
        [`${GSPOT_FOLDER}/owned.txt`, 'authored.txt'].map((path) => ({
            path,
            next: { bytes: Buffer.from('replacement'), mode: 0o644 },
        })),
    );
    expect(() => {
        writePlans(fileSystem, plans);
    }).toThrow(AUTHORED_REFUSAL);
    expect(await readFile(join(sandbox.path, `${GSPOT_FOLDER}/owned.txt`), 'utf8')).toBe('installed');
    expect(await readFile(join(sandbox.path, 'authored.txt'), 'utf8')).toBe('keep authored');
});

test.each(['edited', 'deleted'])('a reviewed authored file that was %s is not replaced', async (change) => {
    await using sandbox = await testdir({ 'authored.txt': 'reviewed\n' });
    const fileSystem = openFileSystem(sandbox.path);
    const previous = fileSystem.read('authored.txt');
    await (change === 'edited'
        ? writeFile(join(sandbox.path, 'authored.txt'), AUTHORED_EDIT)
        : unlink(join(sandbox.path, 'authored.txt')));
    const plans = planReplacements(fileSystem, [
        { path: 'authored.txt', previous, next: { bytes: Buffer.from('generated\n'), mode: 0o644 } },
    ]);
    expect(() => {
        writePlans(fileSystem, plans);
    }).toThrow(AUTHORED_REFUSAL);
    expect(fileSystem.read('authored.txt')?.bytes.toString('utf8')).toBe(
        change === 'edited' ? AUTHORED_EDIT : undefined,
    );
});

test('a failed write names the files already saved, its own path and a repair command', async () => {
    await using sandbox = await testdir();
    const fileSystem = openFileSystem(sandbox.path);
    const next = { bytes: Buffer.from('hello'), mode: 0o644 };
    const plans = planReplacements(
        fileSystem,
        ['gspot.toml', 'second.txt', 'third.txt'].map((path) => ({ path, next })),
    );
    const disk = {
        ...fileSystem,
        write: (path: string, contents: typeof next) => {
            if (path === 'second.txt') throw new GspotError('filesystem', 'Disk full.');
            fileSystem.write(path, contents);
        },
    };
    expect(() => {
        writePlans(disk, plans);
    }).toThrow(/gspot\.toml.*second\.txt.*Disk full.*gspot install/su);
    expect(fileSystem.read('gspot.toml')?.bytes).toStrictEqual(next.bytes);
    expect(fileSystem.read('third.txt')).toBeUndefined();
});

test('a repeated destination refuses every write in the batch', async () => {
    await using sandbox = await testdir();
    const fileSystem = openFileSystem(sandbox.path);
    const plans = planReplacements(
        fileSystem,
        ['first', 'second'].map((text) => ({ path: 'target.txt', next: { bytes: Buffer.from(text), mode: 0o644 } })),
    );
    expect(() => {
        writePlans(fileSystem, plans);
    }).toThrow('target.txt');
    expect(fileSystem.read('target.txt')).toBeUndefined();
});
