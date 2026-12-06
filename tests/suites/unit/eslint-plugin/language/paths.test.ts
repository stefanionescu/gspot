import { test, expect } from 'bun:test';
import { getRootFolder, findPathInFolder } from '#eslint-plugin/language/paths.ts';

test('a root setting that is not a string counts as unset', () => {
    const context = { cwd: '/repo', physicalFilename: '/repo/src/cart.ts', settings: { gspot: { root: 1 } } };
    expect(findPathInFolder(getRootFolder(context) ?? context.cwd, context.physicalFilename)).toBe('src/cart.ts');
});
