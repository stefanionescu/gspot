import type { AstroIntegration } from 'astro';
import { fromHtml } from 'hast-util-from-html';
import { toString } from 'hast-util-to-string';
import { toMarkdown } from 'mdast-util-to-markdown';
import { select, selectAll } from 'hast-util-select';
import { gfmTableToMarkdown } from 'mdast-util-gfm-table';
import cliPackage from '#cli-package' with { type: 'json' };
import { RELEASE_TABLE_NAMES } from '#docs/config/changelog.ts';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { toMdast, type Handle, defaultHandlers } from 'hast-util-to-mdast';
import { type HastNode, defineHastPlugin, type HastVisitorContext } from 'satteri';

import {
    PAGE_FILE,
    MARKDOWN_FILE,
    MARKDOWN_OPTIONS,
    MARKDOWN_SKIPPED,
    MARKDOWN_HEADINGS,
    MARKDOWN_CODE_FRAME,
    MARKDOWN_CODE_TITLE,
    MARKDOWN_ASIDE_CLASS,
    MARKDOWN_TRAILING_LINE,
    MARKDOWN_TITLE_PROPERTY,
} from '#docs/config/markdown-copies.ts';
import {
    TABLE_BOX_CLASS,
    CODE_SEGMENT_END,
    SCROLL_FADE_CLASS,
    CODE_SEGMENT_CLASS,
    TABLE_HEADING_TAGS,
    CODE_SEGMENT_HYPHEN,
    CODE_WRAP_CHARACTER,
    CODE_LANGUAGE_TITLES,
    MIGRATION_TABLE_NAMES,
    COMMAND_TABLE_PURPOSES,
    CODE_SEGMENT_MAX_LENGTH,
} from '#docs/config/site.ts';

type HastTable = Extract<HastNode, { type: 'element' | 'mdxJsxFlowElement' }>;
type HastElement = Parameters<Handle>[1];
type MdastNode = ReturnType<typeof toMdast>;

/**
Keep the nodes whose tag passes the test. MDX markup holds JSX elements, which give their tag as `name`.
*/
function filterElements(nodes: readonly HastNode[], isWanted: (tagName: string) => boolean): HastNode[] {
    return nodes.filter((node) => {
        const tagName = node.type === 'element' ? node.tagName : undefined;
        const jsxName = node.type === 'mdxJsxFlowElement' ? node.name : undefined;
        return isWanted(tagName ?? jsxName ?? '');
    });
}

function findReleaseTableName(context: HastVisitorContext): string | undefined {
    const page = context.fileURL?.pathname.split('/').at(-1)?.replace(/\.md$/u, '') ?? '';
    const names = RELEASE_TABLE_NAMES.get(page);
    if (names === undefined) return undefined;
    const index = Number(context.data['releaseTable'] ?? 0);
    context.data['releaseTable'] = index + 1;
    const name = names[index];
    if (name === undefined) throw new Error(`A table in the notes for ${page} needs a name.`);
    return name;
}

function nameTable(context: HastVisitorContext, heading: string, headers: string[]): string {
    const [first = ''] = headers;
    const purpose = COMMAND_TABLE_PURPOSES.get(first);
    if (heading.startsWith('gspot ') && purpose !== undefined) return `${heading} ${purpose}`;
    if (heading === 'Lint rules') return MIGRATION_TABLE_NAMES.get(first) ?? heading;

    return findReleaseTableName(context) ?? (heading === '' ? headers.join(', ') : heading);
}

/**
The scrollable region takes keyboard focus. Name its purpose so readers can tell tables under one heading apart.
*/
function buildTableBox(
    table: Readonly<HastTable>,
    context: HastVisitorContext,
): Extract<HastNode, { type: 'element' }> {
    const siblings = context.parent(table).children.slice(0, context.indexOf(table));
    const heading = filterElements(siblings, (tagName) => TABLE_HEADING_TAGS.has(tagName)).at(-1);
    const [head] = filterElements(table.children, (tagName) => tagName === 'thead');
    const [row] =
        head !== undefined && 'children' in head ? filterElements(head.children, (tagName) => tagName === 'tr') : [];
    const cells =
        row !== undefined && 'children' in row ? filterElements(row.children, (tagName) => tagName === 'th') : [];
    const headers = cells.map((cell) => context.textContent(cell).trim());
    const ariaLabel = nameTable(context, heading === undefined ? '' : context.textContent(heading), headers);
    return {
        type: 'element',
        tagName: 'section',
        properties: { className: [TABLE_BOX_CLASS, SCROLL_FADE_CLASS], tabIndex: 0, ariaLabel },
        children: [],
    };
}

/**
Wrap each table of the docs, from Markdown or from MDX markup, in a box that scrolls sideways, so a table fills the
column and a wider one scrolls inside the box instead of the page.
*/
export const TABLE_SCROLL_PLUGIN = defineHastPlugin({
    name: 'gspot-table-scroll',
    element: {
        filter: ['table'],
        visit: (node, context) => {
            context.wrapNode(node, buildTableBox(node, context));
        },
    },
    mdxJsxFlowElement: {
        filter: ['table'],
        visit: (node, context) => {
            context.wrapNode(node, buildTableBox(node, context));
        },
    },
});

/**
Split the text of each inline code span where a line may break, so a line breaks only there. A part with a hyphen, such
as `--fix` or `no-console`, keeps to one line, because a browser also breaks a line after a hyphen.
*/
export const INLINE_CODE_PLUGIN = defineHastPlugin({
    name: 'gspot-inline-code',
    element: {
        filter: ['code'],
        visit(node, context) {
            const parent = context.parent(node);
            const [text] = node.children;
            if (parent.type === 'element' && parent.tagName === 'pre') return;
            if (node.children.length !== 1 || text?.type !== 'text' || !CODE_WRAP_CHARACTER.test(text.value)) return;
            const children = text.value.split(' ').flatMap((word, index): HastNode[] => [
                ...(index === 0 ? [] : [{ type: 'text', value: ' ' } as const]),
                ...word
                    .split(CODE_SEGMENT_END)
                    .filter((segment) => segment !== '')
                    .flatMap((segment, position): HastNode[] => [
                        ...(position === 0
                            ? []
                            : [{ type: 'element' as const, tagName: 'wbr', properties: {}, children: [] }]),
                        segment.includes(CODE_SEGMENT_HYPHEN) && segment.length <= CODE_SEGMENT_MAX_LENGTH
                            ? {
                                  type: 'element',
                                  tagName: 'span',
                                  properties: { className: [CODE_SEGMENT_CLASS] },
                                  children: [{ type: 'text', value: segment }],
                              }
                            : { type: 'text', value: segment },
                    ]),
            ]);
            context.removeChildAt(node, 0);
            context.appendChild(node, children);
        },
    },
});

/**
Mark the parsed page for the conversion, in place: hide the chrome, title each code block of a frame or a window with
the file name in its title, unless the title only says that the block runs in a terminal, and turn each line break of a
heading into a space, so the heading keeps to one line.
*/
function markPage(page: HastElement): void {
    for (const node of selectAll(MARKDOWN_SKIPPED, page)) node.properties['dataMdast'] = 'ignore';
    for (const frame of selectAll(MARKDOWN_CODE_FRAME, page)) {
        const title = select(MARKDOWN_CODE_TITLE, frame);
        const name = title === undefined ? '' : toString(title);
        if (name === '' || name === CODE_LANGUAGE_TITLES.shell) continue;
        for (const block of selectAll('pre', frame)) block.properties[MARKDOWN_TITLE_PROPERTY] = name;
    }
    for (const heading of selectAll(MARKDOWN_HEADINGS, page))
        heading.children = heading.children.map((child) =>
            child.type === 'element' && child.tagName === 'br' ? { type: 'text', value: ' ' } : child,
        );
}

/**
Build the converters of the elements that the copy writes in its own way:
- A code block becomes a fenced block in its language, with its title. A Mermaid marker becomes the source of its
  diagram.
- A tab panel starts with the name of its tab, which the tab list of the page holds.
- A Starlight aside starts with its label, such as Note.
*/
function buildTagConverters(page: HastElement): Record<string, Handle> {
    return {
        pre(_, node): MdastNode {
            const { dataDiagram, dataLanguage } = node.properties;
            if (typeof dataDiagram === 'string')
                return {
                    type: 'code',
                    lang: 'mermaid',
                    meta: null,
                    value: Buffer.from(dataDiagram, 'base64').toString('utf8'),
                };
            const title = node.properties[MARKDOWN_TITLE_PROPERTY];
            return {
                type: 'code',
                lang: typeof dataLanguage === 'string' ? dataLanguage : null,
                meta: typeof title === 'string' ? `title=${JSON.stringify(title)}` : null,
                value: toString(node).replace(MARKDOWN_TRAILING_LINE, ''),
            };
        },
        div(state, node): MdastNode[] {
            const flow = [defaultHandlers.div(state, node)].flat();
            const { role, ariaLabelledBy } = node.properties;
            if (role !== 'tabpanel' || !Array.isArray(ariaLabelledBy)) return flow;
            const tab = select(`[id="${String(ariaLabelledBy[0])}"]`, page);
            if (tab === undefined)
                throw new Error(`A tab panel names the tab ${String(ariaLabelledBy)}, which no element has.`);
            const label: MdastNode = {
                type: 'paragraph',
                children: [{ type: 'strong', children: [{ type: 'text', value: toString(tab) }] }],
            };
            return [label, ...flow];
        },
        aside(state, node): MdastNode[] {
            const flow = [defaultHandlers.aside(state, node)].flat();
            const [first, ...rest] = flow;
            const { className, ariaLabel } = node.properties;
            if (!Array.isArray(className) || !className.includes(MARKDOWN_ASIDE_CLASS) || first?.type !== 'paragraph')
                return flow;
            const opening: MdastNode = {
                ...first,
                children: [
                    { type: 'strong', children: [{ type: 'text', value: `${String(ariaLabel)}:` }] },
                    { type: 'text', value: ' ' },
                    ...first.children,
                ],
            };
            return [opening, ...rest];
        },
    };
}

/**
Convert the main content of a built page to Markdown. The chrome of the page, such as the header, the footer, the
sidebar, the copy buttons, and the mocks that only act out a session, stays out, and each link points to its absolute
URL.
*/
function convertPage(html: string, url: URL): string {
    const page = select('main', fromHtml(html));
    if (page === undefined) throw new Error(`The page ${url.href} has no main element.`);
    markPage(page);
    const base: HastElement = { type: 'element', tagName: 'base', properties: { href: url.href }, children: [] };
    const tree = toMdast({ type: 'root', children: [base, page] }, { handlers: buildTagConverters(page) });
    return toMarkdown(tree, { ...MARKDOWN_OPTIONS, extensions: [gfmTableToMarkdown({ tablePipeAlign: false })] });
}

/**
Starlight wraps the named contents navigation in an unnamed landmark and leaves search buttons able to
submit a form. Expressive Code puts block elements inside code and buttons and gives the copy button only
a tooltip. Fix those components before generating the Markdown copies.
*/
function finishPages({ dir }: { dir: URL }): void {
    const markup = new HTMLRewriter()
        .on('aside.right-sidebar-container', {
            element: (node) => {
                node.tagName = 'div';
            },
        })
        .on('site-search button[data-open-modal], site-search button[data-close-modal]', {
            element: (button) => {
                button.setAttribute('type', 'button');
            },
        })
        .on('.expressive-code .copy button[data-code]', {
            element: (button) => {
                button.setAttribute('type', 'button');
                button.setAttribute('aria-label', button.getAttribute('title') ?? 'Copy code');
            },
        })
        .on('.expressive-code code div, .expressive-code .copy button div', {
            element: (node) => {
                node.tagName = 'span';
            },
        });
    const pages = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter(
        (file) => file === PAGE_FILE || file.endsWith(`/${PAGE_FILE}`),
    );
    for (const file of pages) {
        const route = file.slice(0, -PAGE_FILE.length);
        const copy = `${route}${MARKDOWN_FILE}`;
        const path = new URL(file, dir);
        const source = readFileSync(path, 'utf8');
        const html = markup.transform(source);
        if (html !== source) writeFileSync(path, html);
        writeFileSync(new URL(copy, dir), convertPage(html, new URL(`/${route}`, cliPackage.homepage)));
    }
}

/**
Cloudflare serves the Markdown copy of a page at its URL for requests that accept text/markdown.
*/
export const builtPages: AstroIntegration = {
    name: 'gspot-pages',
    hooks: { 'astro:build:done': finishPages },
};
