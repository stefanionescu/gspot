import { promisify } from 'node:util';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';
import { execFile } from 'node:child_process';
import { buildSitemap } from '#docs/page-dates.ts';
import { openGraphImages } from '#docs/open-graph.ts';
import { markdownCopies } from '#docs/markdown-copies.ts';
import { createMermaidRenderer } from 'mermaid-isomorphic';
import cliPackage from '#cli-package' with { type: 'json' };
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { type HastNode, defineHastPlugin, type HastPluginEntry, type HastVisitorContext } from 'satteri';

import {
    FAVICON,
    SIDEBAR,
    EDIT_URL,
    SITE_ICONS,
    CODE_THEME,
    SITE_TITLE,
    MERMAID_THEME,
    REPOSITORY_URL,
    TITLE_DELIMITER,
    TABLE_BOX_CLASS,
    CODE_THEME_LIGHT,
    CODE_SEGMENT_END,
    SCROLL_FADE_CLASS,
    CODE_SEGMENT_CLASS,
    TABLE_HEADING_TAGS,
    CODE_SEGMENT_HYPHEN,
    CODE_WRAP_CHARACTER,
    CODE_LANGUAGE_TITLES,
    CODE_SEGMENT_MAX_LENGTH,
} from '#docs/config/site.ts';

// A stylesheet up to this size goes into the page, so the first paint does not wait for it. The home page styles fit,
// and the shared Starlight and code block styles stay files that the browser caches.
const INLINE_STYLESHEET_BYTES = 12_288;

const MERMAID_FONT = '"Schibsted Grotesk Variable", sans-serif';
const MERMAID_FONT_STYLES = new URL('node_modules/@fontsource-variable/schibsted-grotesk/index.css', import.meta.url);
const PLAYWRIGHT_CLI = fileURLToPath(new URL('node_modules/playwright/cli.js', import.meta.url));
const MERMAID_CLASS = 'language-mermaid';
const MERMAID_SOURCE_CLASS = 'mermaid-source';
const MERMAID_SOURCE = /<pre class="mermaid-source" data-diagram="([A-Za-z0-9+/=]*)"[^>]*>[^<]*<\/pre>/gu;
const MERMAID_LABEL = /aria-labelledby="(?<id>[^"]+)"/u;

type HastElement = Extract<HastNode, { type: 'element' }>;
type HastText = Extract<HastNode, { type: 'text' }>;
type HastTable = Extract<HastNode, { type: 'element' | 'mdxJsxFlowElement' }>;

function readMermaidText(node: Readonly<HastElement>): HastText | undefined {
    const [code] = node.children;
    if (code?.type !== 'element') return undefined;
    const classes = code.properties.className;
    if (!Array.isArray(classes) || !classes.includes(MERMAID_CLASS)) return undefined;
    const [text] = code.children;
    if (text?.type !== 'text') throw new Error('A mermaid code block holds markup instead of plain text.');
    return text;
}

/**
Mark each `mermaid` code block for the build, which draws it once Chromium can run. The marker keeps the diagram
source as text, so the dev server shows the source, and `data-diagram` keeps it exact.
*/
const MERMAID_SOURCE_PLUGIN = defineHastPlugin({
    name: 'gspot-mermaid-source',
    element: {
        filter: ['pre'],
        visit(node) {
            const text = readMermaidText(node);
            if (text === undefined) return;
            return {
                type: 'element',
                tagName: 'pre',
                properties: {
                    className: [MERMAID_SOURCE_CLASS],
                    dataDiagram: Buffer.from(text.value).toString('base64'),
                },
                children: [text],
            };
        },
    },
});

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

/**
Build the box that scrolls a table sideways: a section that takes keyboard focus, so a keyboard can scroll it too. Its
name is the heading above the table, or the header cells of a table that no heading comes before.
*/
function buildTableBox(table: Readonly<HastTable>, context: HastVisitorContext): HastElement {
    const siblings = context.parent(table).children.slice(0, context.indexOf(table));
    const heading = filterElements(siblings, (tagName) => TABLE_HEADING_TAGS.has(tagName)).at(-1);
    const [head] = filterElements(table.children, (tagName) => tagName === 'thead');
    const [row] =
        head !== undefined && 'children' in head ? filterElements(head.children, (tagName) => tagName === 'tr') : [];
    const cells =
        row !== undefined && 'children' in row ? filterElements(row.children, (tagName) => tagName === 'th') : [];
    const ariaLabel =
        heading === undefined
            ? cells.map((cell) => context.textContent(cell).trim()).join(', ')
            : context.textContent(heading);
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
const TABLE_SCROLL_PLUGIN = defineHastPlugin({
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
const INLINE_CODE_PLUGIN = defineHastPlugin({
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
Replace each Mermaid marker in the built pages with its diagram. Chromium draws each one at its own size, so its labels
keep the size of the text, in a box that scrolls sideways on a narrow screen. The light theme inverts the dark drawing,
so the page holds one copy of each label. Playwright pins the Chromium that the build installs first.

@param folder the build output
*/
async function replaceMermaidMarkers(folder: URL): Promise<void> {
    const pages = readdirSync(folder, { recursive: true, encoding: 'utf8' })
        .filter((path) => path.endsWith('.html'))
        .map((path) => ({ file: new URL(path, folder), html: readFileSync(new URL(path, folder), 'utf8') }))
        .filter(({ html }) => html.includes(MERMAID_SOURCE_CLASS));
    const diagrams = pages.flatMap(({ html }) =>
        html
            .matchAll(MERMAID_SOURCE)
            .map(([, encoded = '']) => Buffer.from(encoded, 'base64').toString('utf8'))
            .toArray(),
    );
    if (diagrams.length === 0) return;
    await promisify(execFile)(process.execPath, [PLAYWRIGHT_CLI, 'install', '--only-shell', 'chromium']);
    const drawDiagrams = createMermaidRenderer({ browserType: chromium });
    const results = await drawDiagrams(diagrams, {
        css: MERMAID_FONT_STYLES,
        prefix: 'mermaid',
        mermaidConfig: {
            theme: 'base',
            fontFamily: MERMAID_FONT,
            themeVariables: MERMAID_THEME,
            flowchart: { useMaxWidth: false },
        },
    });
    const failure = results.find((result) => result.status === 'rejected');
    if (failure !== undefined) throw new Error(`Mermaid could not draw a diagram: ${String(failure.reason)}`);
    // The box takes its name from the title of its diagram.
    const figures = results
        .flatMap((result) => (result.status === 'fulfilled' ? [result.value.svg] : []))
        .map(
            (svg) =>
                `<section class="mermaid-diagram ${SCROLL_FADE_CLASS}" tabindex="0" ` +
                `aria-labelledby="${MERMAID_LABEL.exec(svg)?.groups?.['id'] ?? ''}">${svg}</section>`,
        )
        .values();
    for (const { file, html } of pages)
        writeFileSync(
            file,
            html.replaceAll(MERMAID_SOURCE, () => figures.next().value ?? ''),
        );
}

export default defineConfig({
    site: cliPackage.homepage,
    prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
    vite: {
        build: {
            assetsInlineLimit: (filePath, content) =>
                filePath.endsWith('.css') ? content.length <= INLINE_STYLESHEET_BYTES : undefined,
        },
        resolve: {
            tsconfigPaths: true,
            alias: {
                '#docs': fileURLToPath(new URL('src', import.meta.url)),
                '#cli-package': fileURLToPath(new URL('../packages/cli/package.json', import.meta.url)),
                // The CLI exports this entry under a condition that only this repository sets, so npm serves no path to it.
                '@gspothq/cli/reference': fileURLToPath(new URL('../packages/cli/src/reference.ts', import.meta.url)),
            },
        },
        oxc: { target: 'es2022' },
        environments: { prerender: { resolve: { external: ['satteri'] } } },
    },
    integrations: [
        // The Markdown copies come before the Mermaid step, which draws each diagram over its marker, so that a copy
        // keeps the source of each diagram.
        markdownCopies,
        {
            name: 'gspot-markdown',
            hooks: {
                'astro:config:setup': ({ config }) => {
                    const { processor } = config.markdown;
                    if (processor.name !== 'satteri')
                        throw new Error(
                            'The Mermaid diagrams, the table boxes, and the inline code need the satteri Markdown processor.',
                        );
                    (processor.options as { hastPlugins: HastPluginEntry[] }).hastPlugins.unshift(
                        MERMAID_SOURCE_PLUGIN,
                        TABLE_SCROLL_PLUGIN,
                        INLINE_CODE_PLUGIN,
                    );
                },
                'astro:build:done': ({ dir }) => replaceMermaidMarkers(dir),
            },
        },
        starlight({
            title: SITE_TITLE,
            titleDelimiter: TITLE_DELIMITER,
            description: cliPackage.description,
            routeMiddleware: './src/route-data.ts',
            favicon: FAVICON,
            disable404Route: true,
            head: SITE_ICONS.map((attrs) => ({ tag: 'link', attrs })),
            components: {
                Head: './src/components/starlight/Head.astro',
                Header: './src/components/starlight/Header.astro',
                Footer: './src/components/starlight/Footer.astro',
                PageTitle: './src/components/starlight/PageTitle.astro',
                ThemeProvider: './src/components/starlight/theme/Provider.astro',
                MobileMenuToggle: './src/components/starlight/MobileMenuToggle.astro',
                Sidebar: './src/components/starlight/Sidebar.astro',
                TableOfContents: './src/components/starlight/TableOfContents.astro',
                TwoColumnContent: './src/components/starlight/TwoColumnContent.astro',
            },
            expressiveCode: {
                themes: [CODE_THEME, CODE_THEME_LIGHT],
                defaultProps: {
                    frame: 'code',
                    overridesByLang: { shell: { title: CODE_LANGUAGE_TITLES.shell } },
                },
                styleOverrides: {
                    borderRadius: 'var(--radius-window)',
                    borderColor: 'var(--color-hairline)',
                    codeFontFamily: 'var(--font-mono)',
                    codeFontSize: 'var(--font-size-code)',
                    codeLineHeight: 'var(--line-height-code)',
                    codePaddingBlock: '16px',
                    codePaddingInline: '20px',
                    uiFontFamily: 'var(--font-mono)',
                    uiFontSize: 'var(--font-size-small)',
                    uiLineHeight: '22px',
                    uiPaddingBlock: '11px',
                    uiPaddingInline: '16px',
                    frames: {
                        frameBoxShadowCssValue: 'none',
                        editorActiveTabBackground: 'transparent',
                        editorActiveTabForeground: 'var(--color-text-secondary)',
                        editorActiveTabBorderColor: 'transparent',
                        editorActiveTabIndicatorHeight: '0px',
                        editorActiveTabIndicatorTopColor: 'transparent',
                        editorActiveTabIndicatorBottomColor: 'transparent',
                        editorTabsMarginInlineStart: '0px',
                        editorTabsMarginBlockStart: '0px',
                        editorTabBorderRadius: '0px',
                        editorTabBarBackground: 'transparent',
                        editorTabBarBorderColor: 'var(--color-hairline)',
                        editorTabBarBorderBottomColor: 'var(--color-hairline)',
                        inlineButtonForeground: 'var(--color-text-secondary)',
                        inlineButtonBorderOpacity: '0',
                        inlineButtonBackgroundIdleOpacity: '0',
                        inlineButtonBackgroundHoverOrFocusOpacity: '0.1',
                    },
                },
            },
            editLink: { baseUrl: EDIT_URL },
            customCss: ['./src/styles/tokens.css', './src/styles/base.css', './src/styles/docs.css'],
            social: [{ icon: 'github', label: 'GitHub', href: REPOSITORY_URL }],
            sidebar: SIDEBAR,
        }),
        openGraphImages,
        buildSitemap(new URL('../', import.meta.url)),
    ],
});
