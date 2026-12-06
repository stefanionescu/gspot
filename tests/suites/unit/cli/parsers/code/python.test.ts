import { realpathSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { DOCSTRING_CASES } from '#tests/config/parsers/comments.ts';
import { findDocstring, parsePythonModule } from '#cli/parsers/code/python.ts';

test.each(DOCSTRING_CASES)('a Python %p string has docstring value %p', async (prefix, expected) => {
    const parsed = await parsePythonModule('source.py', `def example():\n    ${prefix}"todo"\n    return 1\n`, {
        cache: { root: realpathSync(process.cwd()), sources: new Map(), texts: new WeakMap(), values: new Map() },
    });
    using _tree = parsed.tree;
    expect(findDocstring(parsed.statements[0]!)?.text).toBe(expected);
});
