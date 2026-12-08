import { promisify } from 'node:util';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';
import { execFile } from 'node:child_process';
import { openGraphImages } from '#docs/open-graph.ts';
import { createMermaidRenderer } from 'mermaid-isomorphic';
import cliPackage from '#cli-package' with { type: 'json' };
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { type HastNode, defineHastPlugin, type HastPluginEntry } from 'satteri';

import {
    FAVICON,
    PALETTE,
    SIDEBAR,
    EDIT_URL,
    SITE_ICONS,
    CODE_THEME,
    SITE_TITLE,
    REPOSITORY_URL,
    CODE_THEME_LIGHT,
    CODE_LANGUAGE_TITLES,
} from '#docs/config/site.ts';

// A stylesheet up to this size goes into the page, so the first paint does not wait for it. The home page styles fit,
// and the shared Starlight and code block styles stay files that the browser caches.
const INLINE_STYLESHEET_BYTES = 12_288;

const MERMAID_THEMES = Object.fromEntries(
    Object.entries(PALETTE).map(([theme, colors]) => [
        theme,
        {
            background: colors.black,
            mainBkg: colors['accent-low'],
            primaryColor: colors['accent-low'],
            primaryTextColor: colors.white,
            primaryBorderColor: colors.accent,
            secondaryColor: colors['gray-6'],
            tertiaryColor: colors['gray-6'],
            lineColor: colors['gray-3'],
            textColor: colors.white,
            edgeLabelBackground: colors.black,
            clusterBkg: colors['gray-6'],
            clusterBorder: colors['gray-4'],
        },
    ]),
);
const MERMAID_FONT = '"Schibsted Grotesk Variable", sans-serif';
const MERMAID_FONT_STYLES = new URL('node_modules/@fontsource-variable/schibsted-grotesk/index.css', import.meta.url);
const PLAYWRIGHT_CLI = fileURLToPath(new URL('node_modules/playwright/cli.js', import.meta.url));
const MERMAID_CLASS = 'language-mermaid';
const MERMAID_SOURCE_CLASS = 'mermaid-source';
const TABLE_SCROLL_BOX = {
    type: 'element' as const,
    tagName: 'div',
    properties: { className: ['table-scroll'], tabIndex: 0 },
    children: [],
};
const MERMAID_SOURCE = /<pre class="mermaid-source" data-diagram="([A-Za-z0-9+/=]*)"[^>]*>[^<]*<\/pre>/gu;

type HastElement = Extract<HastNode, { type: 'element' }>;
type HastText = Extract<HastNode, { type: 'text' }>;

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
Wrap each table of the docs, from Markdown or from MDX markup, in a box that scrolls sideways, so a table fills the
column and a wider one scrolls inside the box instead of the page. The box takes keyboard focus, so a keyboard can
scroll it too.
*/
const TABLE_SCROLL_PLUGIN = defineHastPlugin({
    name: 'gspot-table-scroll',
    element: {
        filter: ['table'],
        visit: (node, context) => {
            context.wrapNode(node, TABLE_SCROLL_BOX);
        },
    },
    mdxJsxFlowElement: {
        filter: ['table'],
        visit: (node, context) => {
            context.wrapNode(node, TABLE_SCROLL_BOX);
        },
    },
});

async function drawMermaidTheme(diagrams: string[], theme: keyof typeof PALETTE): Promise<string[]> {
    const drawDiagrams = createMermaidRenderer({ browserType: chromium });
    const results = await drawDiagrams(diagrams, {
        css: MERMAID_FONT_STYLES,
        prefix: `mermaid-${theme}`,
        mermaidConfig: { theme: 'base', fontFamily: MERMAID_FONT, themeVariables: MERMAID_THEMES[theme] },
    });
    const failure = results.find((result) => result.status === 'rejected');
    if (failure !== undefined) throw new Error(`Mermaid could not draw a diagram: ${String(failure.reason)}`);
    return results.flatMap((result) => (result.status === 'fulfilled' ? [result.value.svg] : []));
}

/**
Replace each Mermaid marker in the built pages with a light and a dark SVG. The stylesheet shows the one that matches
the `data-theme` of the page. Chromium draws them, so the build installs it first, as Playwright pins it.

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
    const [light, dark] = await Promise.all([drawMermaidTheme(diagrams, 'light'), drawMermaidTheme(diagrams, 'dark')]);
    const figures = light
        .map(
            (svg, position) =>
                `<div class="mermaid-diagram"><div class="mermaid-diagram-light">${svg}</div>` +
                `<div class="mermaid-diagram-dark">${dark[position] ?? ''}</div></div>`,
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
        {
            name: 'gspot-markdown',
            hooks: {
                'astro:config:setup': ({ config }) => {
                    const { processor } = config.markdown;
                    if (processor.name !== 'satteri')
                        throw new Error(
                            'The Mermaid diagrams and the table boxes need the satteri Markdown processor.',
                        );
                    (processor.options as { hastPlugins: HastPluginEntry[] }).hastPlugins.unshift(
                        MERMAID_SOURCE_PLUGIN,
                        TABLE_SCROLL_PLUGIN,
                    );
                },
                'astro:build:done': ({ dir }) => replaceMermaidMarkers(dir),
            },
        },
        starlight({
            title: SITE_TITLE,
            description: cliPackage.description,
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
            },
            expressiveCode: {
                themes: [CODE_THEME, CODE_THEME_LIGHT],
                defaultProps: {
                    frame: 'code',
                    wrap: true,
                    hangingIndent: 2,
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
    ],
});
