import { posix } from 'node:path';
import { testdir } from 'testdirs';
import { realpathSync } from 'node:fs';
import { test, expect } from 'bun:test';
import type { GspotError } from '#cli/system/errors.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { PACKAGE_LINE_CASES, LOCKED_VERSION_CASES } from '#tests/config/parsers/projects.ts';
import { readLockedVersions, findLockedPackageLine } from '#cli/parsers/projects/lockfiles.ts';

test.each([...LOCKED_VERSION_CASES])(
    '$name reads the direct dependency versions of its importer',
    async ({ file, folder, text }) => {
        await using sandbox = await testdir({
            [posix.join(folder, 'package.json')]: '{"dependencies":{"react":"^18.3.0","react-dom":"18.3.1"}}',
            [file]: text,
        });
        expect(
            readLockedVersions(
                { root: realpathSync(sandbox.path), sources: new Map(), texts: new WeakMap(), values: new Map() },
                folder,
            ),
        ).toStrictEqual({
            path: file,
            versions: new Map([
                ['react', '18.3.1'],
                ['react-dom', '18.3.1'],
            ]),
        });
    },
);

test('a pnpm lockfile that is not valid YAML gives a parse error of one line', async () => {
    await using sandbox = await testdir({ 'pnpm-lock.yaml': 'importers:\n  .: {dependencies: [}\n' });
    expect(() =>
        readLockedVersions(
            { root: realpathSync(sandbox.path), sources: new Map(), texts: new WeakMap(), values: new Map() },
            '',
        ),
    ).toThrow(matchFields<GspotError>({ code: 'parse', message: expect.not.stringContaining('\n') as string }));
});

test.each(PACKAGE_LINE_CASES)('the line of a locked package is $name', ({ text, expected }) => {
    expect(findLockedPackageLine(text, 'strict', '1.0.0')).toBe(expected);
});

test('a locked package name matches itself, and each regular expression syntax character in it stays literal', () => {
    const name = String.raw`a.b*c+d?e^f$g{h}i(j)k|l[m]n\o/p-q`;
    expect(findLockedPackageLine(`[[package]]\nname = "${name}"\n`, name, '1.0.0')).toBe(2);
    expect(findLockedPackageLine('axb==1.0.0\na.b==1.0.0\n', 'a.b', '1.0.0')).toBe(2);
});
