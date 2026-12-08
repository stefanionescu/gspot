import type { AstroIntegration } from 'astro';
import { fromHtml } from 'hast-util-from-html';
import { toString } from 'hast-util-to-string';
import { toMarkdown } from 'mdast-util-to-markdown';
import { select, selectAll } from 'hast-util-select';
import { gfmTableToMarkdown } from 'mdast-util-gfm-table';
import cliPackage from '#cli-package' with { type: 'json' };
import { CODE_LANGUAGE_TITLES } from '#docs/config/site.ts';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { toMdast, type Handle, defaultHandlers } from 'hast-util-to-mdast';

import {
    PAGE_FILE,
    MARKDOWN_HOME,
    MARKDOWN_OPTIONS,
    MARKDOWN_SKIPPED,
    MARKDOWN_HEADINGS,
    MARKDOWN_EXTENSION,
    MARKDOWN_CODE_FRAME,
    MARKDOWN_CODE_TITLE,
    MARKDOWN_ASIDE_CLASS,
    MARKDOWN_TRAILING_LINE,
    MARKDOWN_TITLE_PROPERTY,
} from '#docs/config/markdown-copies.ts';

type HastElement = Parameters<Handle>[1];
type MdastNode = ReturnType<typeof toMdast>;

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
Write a Markdown copy of each built page beside it, from the built HTML, so the copy holds what the page shows. A page
at `<route>/` gets `<route>.md`, and the home page gets `index.md`.
*/
function writeMarkdownCopies({ dir }: { dir: URL }): void {
    const pages = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter(
        (file) => file === PAGE_FILE || file.endsWith(`/${PAGE_FILE}`),
    );
    for (const file of pages) {
        const route = file.slice(0, -PAGE_FILE.length);
        const copy = route === '' ? MARKDOWN_HOME : `${route.slice(0, -1)}${MARKDOWN_EXTENSION}`;
        const html = readFileSync(new URL(file, dir), 'utf8');
        writeFileSync(new URL(copy, dir), convertPage(html, new URL(`/${route}`, cliPackage.homepage)));
    }
}

/**
Write a Markdown copy of each built page, which coding agents read instead of the HTML.
*/
export const markdownCopies: AstroIntegration = {
    name: 'gspot-markdown-copies',
    hooks: { 'astro:build:done': writeMarkdownCopies },
};
