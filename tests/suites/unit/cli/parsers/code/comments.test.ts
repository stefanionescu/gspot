import { realpathSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { NOQA_BODY_SAMPLE } from '#tests/config/setup/languages.ts';
import { parseComments, stripCommentEnd } from '#cli/parsers/code/comments.ts';

import {
    COMMENT_BOUNDARIES,
    COMPONENT_COMMENTS,
    MDX_EXPORT_COMMENT,
    OVERLAPPING_COMMENTS,
    QUOTED_EMPTY_COMMENTS,
} from '#tests/config/parsers/comments.ts';

async function listMarkedLines(path: string, source: string, tags: readonly string[]): Promise<number[]> {
    const cache = { root: realpathSync(process.cwd()), sources: new Map(), texts: new WeakMap(), values: new Map() };
    const comments = await parseComments(path, source, tags, { cache });
    return comments
        .filter((comment) => /^(?:\/\/|\/\*|#|--|<!--) ?marker:/u.test(stripCommentEnd(comment.text)))
        .map((comment) => comment.line);
}

test.each(COMMENT_BOUNDARIES.map(([label, path, source, line, tags]) => ({ label, path, source, line, tags })))(
    '$label: only the comment after the string counts as a comment',
    async ({ path, source, line, tags }) => {
        expect(await listMarkedLines(path, source, tags)).toStrictEqual([line]);
    },
);

test.each([
    ...COMPONENT_COMMENTS,
    ...COMPONENT_COMMENTS.map((sample) => ({ ...sample, path: sample.path.toUpperCase() })),
])('component comments keep script, style, and markup positions in $path', async ({ path, source, lines }) => {
    expect(await listMarkedLines(path, source, [])).toStrictEqual([...lines]);
});

test.each(OVERLAPPING_COMMENTS)('$label reads as the one comment around it', async ({ path, source, lines }) => {
    const cache = { root: realpathSync(process.cwd()), sources: new Map(), texts: new WeakMap(), values: new Map() };
    const comments = await parseComments(path, source, [], { cache });
    expect(comments.map(({ line }) => line)).toStrictEqual([...lines]);
});

test('an empty HTML comment in an attribute value or a script string is text', async () => {
    const cache = { root: realpathSync(process.cwd()), sources: new Map(), texts: new WeakMap(), values: new Map() };
    expect(await parseComments('page.html', QUOTED_EMPTY_COMMENTS, [], { cache })).toStrictEqual([]);
});

test('MDX recognizes expression and HTML comments without reading comments from exported strings or code', async () => {
    const cache = { root: realpathSync(process.cwd()), sources: new Map(), texts: new WeakMap(), values: new Map() };
    const comments = await parseComments(
        'page.mdx',
        'export const value = "{/* hidden */}";\n\n{/* visible */}\n```mdx\n{/* fenced */}\n<!-- fenced -->\n```\n`{/* inline */}`\n\n<!-- vale off -->\n',
        [],
        { cache },
    );
    expect(comments.map(({ line, text }) => ({ line, text }))).toStrictEqual([
        { line: 3, text: '/* visible */' },
        { line: 10, text: '<!-- vale off -->' },
    ]);
});

test.each(['\n', '\r\n'])(
    'a brace comment on a later line of an MDX export is not a comment: %j line endings',
    async (newline: string) => {
        const cache = {
            root: realpathSync(process.cwd()),
            sources: new Map(),
            texts: new WeakMap(),
            values: new Map(),
        };
        const source = MDX_EXPORT_COMMENT.split('\n').join(newline);
        expect(await parseComments('page.mdx', source, [], { cache })).toStrictEqual([]);
    },
);

test('a comment in the body of a SQL function is listed at its file line, and the same comment in a PL/v8 body is not', async () => {
    const cache = { root: realpathSync(process.cwd()), sources: new Map(), texts: new WeakMap(), values: new Map() };
    const { path, source, line } = NOQA_BODY_SAMPLE;
    const comments = await parseComments(path, source, [], { cache });
    expect(comments.map((comment) => comment.line)).toStrictEqual([line]);
    expect(await parseComments(path, source.replace('LANGUAGE sql', 'LANGUAGE plv8'), [], { cache })).toStrictEqual([]);
});
