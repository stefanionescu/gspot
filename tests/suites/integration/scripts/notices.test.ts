import { join } from 'node:path';
import { testdir } from 'testdirs';
import { existsSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { NOTICE_COMMAND } from '#tests/setup/cli/scripts.ts';
import { spawnBlockingCommand } from '#tests/setup/system/processes.ts';

function createBundle(files: Record<string, string>) {
    const modules = Object.fromEntries(
        Object.keys(files)
            .filter((path) => path.endsWith('/package.json'))
            .map((path) => [path.replace(/package\.json$/u, 'index.js'), {}]),
    );
    return testdir({ ...files, 'bundle.json': JSON.stringify({ inputs: modules }) });
}

test.each([{ name: ' ', version: '1.0.0' }, { name: 'a', version: '' }, {}])(
    'a bundled package must identify itself before its notice can be merged (%j)',
    async (fields) => {
        await using sandbox = await createBundle({
            'node_modules/a/package.json': JSON.stringify({ ...fields, license: 'MIT' }),
        });
        const result = spawnBlockingCommand(NOTICE_COMMAND, { cwd: sandbox.path });
        expect(result.code).not.toBe(0);
        expect(result.stderr).toContain('Missing package name or version in node_modules/a/package.json');
        expect(existsSync(join(sandbox.path, 'out.md'))).toBe(false);
    },
);

test.each([
    { license: ' ', licenses: undefined },
    { license: undefined, licenses: [] },
    { license: { type: '' }, licenses: [{ type: ' '.repeat(3) }] },
    { license: undefined, licenses: undefined },
])('a package without usable license metadata or text fails (%j)', async (fields) => {
    await using sandbox = await createBundle({
        'node_modules/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0', ...fields }),
        'node_modules/a/LICENSE': ' \n',
    });
    const result = spawnBlockingCommand(NOTICE_COMMAND, { cwd: sandbox.path });
    expect(result.code).not.toBe(0);
    expect(result.stderr).toContain('a 1.0.0 names no license');
    expect(existsSync(join(sandbox.path, 'out.md'))).toBe(false);
});

test('notices preserve scoped license text, sort files and packages and combine equal duplicates', async () => {
    const metadata = JSON.stringify({
        name: '@pkg/cli',
        version: '1.0.0',
        licenses: [{ type: '' }, { type: ' MIT ' }],
    });
    await using sandbox = await createBundle({
        'node_modules/z/package.json': JSON.stringify({
            name: 'z',
            version: '1.0.0',
            license: ' ISC ',
            author: 'Bob',
            repository: { url: 'https://example.org/z' },
        }),
        ...Object.fromEntries(
            ['node_modules/@pkg/cli', 'node_modules/z/node_modules/@pkg/cli'].flatMap((folder) => [
                [`${folder}/package.json`, metadata],
                [`${folder}/NOTICE`, '  Author notice\nKeep this indentation.'],
                [`${folder}/Licence.txt`, 'Permission granted.'],
            ]),
        ),
    });
    const result = spawnBlockingCommand(NOTICE_COMMAND, { cwd: sandbox.path });
    expect(result.code, result.stderr).toBe(0);
    const text = await readFile(join(sandbox.path, 'out.md'), 'utf8');
    expect(text.match(/## @pkg\/cli 1\.0\.0/gu)).toHaveLength(1);
    expect(text).toContain('License: MIT\n\nPermission granted.\n\n  Author notice\nKeep this indentation.');
    expect(text).toContain('License: ISC\n\nAuthor: Bob\n\nRepository: https://example.org/z');
    expect(text.indexOf('## @pkg/cli')).toBeLessThan(text.indexOf('## z 1.0.0'));
});

test('different terms for the same package version stop the build before output', async () => {
    const metadata = JSON.stringify({ name: 'shared', version: '2.0.0' });
    await using sandbox = await createBundle({
        'node_modules/shared/package.json': metadata,
        'node_modules/shared/COPYING': 'First terms',
        'node_modules/inner/node_modules/shared/package.json': metadata,
        'node_modules/inner/node_modules/shared/COPYING': 'Different terms',
    });
    const result = spawnBlockingCommand(NOTICE_COMMAND, { cwd: sandbox.path });
    expect(result.code).not.toBe(0);
    expect(result.stderr).toContain('shared@2.0.0');
    expect(existsSync(join(sandbox.path, 'out.md'))).toBe(false);
});
