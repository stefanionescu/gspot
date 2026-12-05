import { test, expect } from 'bun:test';
import { parseComments, stripCommentEnd } from '#cli/parsers/code/comments.ts';

import {
    COMMENT_BOUNDARIES,
    COMPONENT_COMMENTS,
    MDX_EXPORT_COMMENT,
    OVERLAPPING_COMMENTS,
    QUOTED_EMPTY_COMMENTS,
} from '#tests/config/parsers/comments.ts';

async function listMarkedLines(path: string, source: string, tags: readonly string[]): Promise<number[]> {
    const comments = await parseComments(path, source, tags);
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
    const comments = await parseComments(path, source, []);
    expect(comments.map(({ line }) => line)).toStrictEqual([...lines]);
});

test('an empty HTML comment in an attribute value or a script string is text', async () => {
    expect(await parseComments('page.html', QUOTED_EMPTY_COMMENTS, [])).toStrictEqual([]);
});

test('MDX recognizes expression and HTML comments without reading comments from exported strings or code', async () => {
    const comments = await parseComments(
        'page.mdx',
        'export const value = "{/* hidden */}";\n\n{/* visible */}\n```mdx\n{/* fenced */}\n<!-- fenced -->\n```\n`{/* inline */}`\n\n<!-- vale off -->\n',
        [],
    );
    expect(comments.map(({ line, text }) => ({ line, text }))).toStrictEqual([
        { line: 3, text: '/* visible */' },
        { line: 10, text: '<!-- vale off -->' },
    ]);
});

test.each(['\n', '\r\n'])(
    'a brace comment on a later line of an MDX export is not a comment: %j line endings',
    async (newline: string) => {
        expect(await parseComments('page.mdx', MDX_EXPORT_COMMENT.split('\n').join(newline), [])).toStrictEqual([]);
    },
);
