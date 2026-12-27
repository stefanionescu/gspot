import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { parse } from '@decimalturn/toml-patch';
import { GspotError } from '#cli/system/errors.ts';
import { NODE_PROGRAM } from '#cli/config/system.ts';
import { readFile, writeFile } from 'node:fs/promises';
import { runGitStep } from '#tests/setup/system/git.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import cliPackage from '#cli-package' with { type: 'json' };
import { MISE_FILES } from '#cli/config/repository/files.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { GSPOT_MISE_TOOL } from '#cli/config/repository/projects.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { TRACKED_LOCKFILE_PIN } from '#tests/config/repository/projects.ts';
import { writePlans, planManagedKeys } from '#cli/repository/files/writes.ts';

import {
    buildPinKeys,
    readGspotPin,
    assertGspotPin,
    findMiseFilePin,
    readRootMiseFiles,
} from '#cli/repository/projects/pin.ts';

async function writePin(root: string, pinPath: string): Promise<string> {
    const fileSystem = openFileSystem(root);
    writePlans(
        fileSystem,
        buildPinKeys(root, pinPath).map(({ path, keys }) => planManagedKeys(fileSystem, path, keys)),
    );
    return readFile(join(root, pinPath), 'utf8');
}

test.each([
    {
        name: 'four spaces',
        input: '{\n    "name": "example"\n}\n',
        expected: `{\n    "name": "example",\n    "devDependencies": {\n        "${cliPackage.name}": "${cliPackage.version}"\n    }\n}\n`,
    },
    {
        name: 'tabs',
        input: '{\n\t"name": "example"\n}\n',
        expected: `{\n\t"name": "example",\n\t"devDependencies": {\n\t\t"${cliPackage.name}": "${cliPackage.version}"\n\t}\n}\n`,
    },
])('the package.json pin keeps $name', async ({ input, expected }) => {
    await using sandbox = await createGitSandbox({ 'package.json': input });
    expect(await writePin(sandbox.path, 'package.json')).toBe(expected);
});

test('a mise.toml whose tools field is not a table refuses the pin and its comparison, and names the file', async () => {
    await using sandbox = await createGitSandbox({ 'mise.toml': 'tools = "node"\n' });
    const error = await captureRejection(writePin(sandbox.path, 'mise.toml'));
    expect(error).toBeInstanceOf(GspotError);
    expect(error.message).toContain('mise.toml');
    expect(await readFile(join(sandbox.path, 'mise.toml'), 'utf8')).toBe('tools = "node"\n');
    const mismatchError = await captureRejection(readGspotPin(sandbox.path, []));
    expect(mismatchError).toBeInstanceOf(GspotError);
    expect(mismatchError.message).toContain('mise.toml');
});

test('a mise pin written as a version list is its first version, the one that mise runs', async () => {
    await using sandbox = await createGitSandbox({
        'mise.toml': '[tools]\nnode = ["22", "20"]\n"npm:@gspothq/cli" = ["0.0.1", "0.0.2"]\n',
    });
    expect(findMiseFilePin(readRootMiseFiles(sandbox.path, MISE_FILES), [NODE_PROGRAM])?.version).toBe('22');
    const pin = await readGspotPin(sandbox.path);
    expect(pin.version).toBe('0.0.1');
});

test('the mise pin is a tool beside the others and keeps their Node.js pin', async () => {
    await using sandbox = await createGitSandbox({ 'mise.toml': '[tools]\nnode = "24.0.0"\n' });
    const text = await writePin(sandbox.path, 'mise.toml');
    expect(text.match(/^node = /gmu)).toStrictEqual(['node = ']);
    expect(text).toContain('node = "24.0.0"');
    const pin = await readGspotPin(sandbox.path);
    expect(pin.version).toBe(cliPackage.version);
});

test('the mise pin adds Node.js when mise.toml has none', async () => {
    await using sandbox = await createGitSandbox({ 'mise.toml': '' });
    const { tools } = parse(await writePin(sandbox.path, 'mise.toml')) as {
        tools: Record<string, unknown>;
    };
    expect(Object.keys(tools)).toStrictEqual([NODE_PROGRAM, GSPOT_MISE_TOOL]);
    const pin = await readGspotPin(sandbox.path);
    expect(pin.version).toBe(cliPackage.version);
});

test('the mise pin leaves Node.js to the .mise.toml that pins it, and is read back from mise.toml', async () => {
    await using sandbox = await createGitSandbox({ '.mise.toml': '[tools]\nnode = "24.0.0"\n' });
    const { tools } = parse(await writePin(sandbox.path, 'mise.toml')) as {
        tools: Record<string, unknown>;
    };
    expect(Object.keys(tools)).toStrictEqual([GSPOT_MISE_TOOL]);
    const pin = await readGspotPin(sandbox.path);
    expect(pin.version).toBe(cliPackage.version);
});

test('the gspot pin is the locked version of a range, and a range without a lockfile is no pin', async () => {
    await using sandbox = await createGitSandbox({
        'package.json': `{"devDependencies": {"${cliPackage.name}": "^0.0.1"}}\n`,
    });
    const unlocked = await readGspotPin(sandbox.path);
    expect(unlocked.version).toBeUndefined();
    await writeFile(
        join(sandbox.path, 'package-lock.json'),
        JSON.stringify({
            packages: {
                '': { devDependencies: { [cliPackage.name]: '^0.0.1' } },
                [`node_modules/${cliPackage.name}`]: { version: '0.0.2' },
            },
        }),
    );
    const untracked = await readGspotPin(sandbox.path);
    expect(untracked.version).toBeUndefined();
    runGitStep(sandbox.path, ['add', 'package-lock.json']);
    const tracked = await readGspotPin(sandbox.path);
    expect(tracked.version).toBe('0.0.2');
});

test('the pin keeps a sorted devDependencies block sorted, and goes last in an unsorted one', async () => {
    await using sorted = await createGitSandbox({
        'package.json': '{\n  "devDependencies": {\n    "@a/first": "1.0.0",\n    "zod": "1.0.0"\n  }\n}\n',
    });
    const { devDependencies: inOrder } = JSON.parse(await writePin(sorted.path, 'package.json')) as {
        devDependencies: Record<string, string>;
    };
    expect(Object.keys(inOrder)).toStrictEqual(['@a/first', '@gspothq/cli', 'zod']);
    await using unsorted = await createGitSandbox({
        'package.json': '{\n  "devDependencies": {\n    "zod": "1.0.0",\n    "@a/first": "1.0.0"\n  }\n}\n',
    });
    const { devDependencies: outOfOrder } = JSON.parse(await writePin(unsorted.path, 'package.json')) as {
        devDependencies: Record<string, string>;
    };
    expect(Object.keys(outOfOrder)).toStrictEqual(['zod', '@a/first', '@gspothq/cli']);
});

test('a package.json pin and a mise.toml pin that differ are both named, with the version to set', async () => {
    await using sandbox = await createGitSandbox({
        'package.json': `{"devDependencies": {"${cliPackage.name}": "0.0.1"}}\n`,
        'mise.toml': '[tools]\n"npm:@gspothq/cli" = "0.0.2"\n',
    });
    const { mismatch } = await readGspotPin(sandbox.path, []);
    expect(mismatch).toContain('package.json pins gspot 0.0.1 and mise.toml pins gspot 0.0.2');
    expect(mismatch).toContain(`set it to ${cliPackage.version}`);
});

test('the refusal of a pin that differs names the package manager of the lockfile that Git tracks at the root', async () => {
    await using sandbox = await createGitSandbox(TRACKED_LOCKFILE_PIN.files, { commit: true });
    const error = await captureRejection(assertGspotPin(sandbox.path));
    expect(error).toMatchObject({ name: 'GspotError', code: 'arguments' });
    expect(error.message).toContain(TRACKED_LOCKFILE_PIN.install);
});
