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
    README_OPENING_BLOCKS,
} from '#docs/config/site.ts';

// A stylesheet up to this size goes into the page, so the first paint does not wait for it. The home page styles fit,
// and the shared Starlight and code block styles stay files that the browser caches.
const INLINE_STYLESHEET_BYTES = 12_288;

function readReadmeSentence(): string {
    const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
    const [, paragraph] = readme.split('\n\n', README_OPENING_BLOCKS);
    if (paragraph === undefined || paragraph === '')
        throw new Error('README.md must open with a paragraph after its title.');
    const [first] = new Intl.Segmenter('en', { granularity: 'sentence' }).segment(
        paragraph.replaceAll('\n', ' ').trim(),
    );
    if (first === undefined) throw new Error('README.md must contain an opening sentence.');
    return first.segment.trim();
}

const README_OPENING = readReadmeSentence();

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
        define: { 'import.meta.env.PUBLIC_GSPOT_README_OPENING': JSON.stringify(README_OPENING) },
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
            name: 'gspot-mermaid',
            hooks: {
                'astro:config:setup': ({ config }) => {
                    const { processor } = config.markdown;
                    if (processor.name !== 'satteri')
                        throw new Error('The Mermaid diagrams need the satteri Markdown processor.');
                    (processor.options as { hastPlugins: HastPluginEntry[] }).hastPlugins.unshift(
                        MERMAID_SOURCE_PLUGIN,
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
                Hero: './src/components/starlight/Hero.astro',
                SiteTitle: './src/components/starlight/SiteTitle.astro',
                ThemeProvider: './src/components/starlight/theme/Provider.astro',
                ThemeSelect: './src/components/starlight/theme/Select.astro',
                MobileMenuToggle: './src/components/starlight/MobileMenuToggle.astro',
                Sidebar: './src/components/starlight/Sidebar.astro',
            },
            expressiveCode: {
                themes: [CODE_THEME],
                defaultProps: { frame: 'code', wrap: true, hangingIndent: 2 },
                styleOverrides: {
                    borderRadius: '0.5rem',
                    codePaddingBlock: '0.875rem',
                    frames: {
                        editorTabBarBackground: 'var(--sl-color-gray-7, var(--sl-color-gray-6))',
                        editorActiveTabForeground: 'var(--sl-color-gray-3)',
                        editorActiveTabIndicatorTopColor: 'transparent',
                        editorTabBarBorderBottomColor: 'var(--sl-color-gray-5)',
                    },
                },
            },
            editLink: { baseUrl: EDIT_URL },
            customCss: ['./src/styles/tokens.css', './src/styles/base.css', './src/theme.css', './src/styles/docs.css'],
            social: [{ icon: 'github', label: 'GitHub', href: REPOSITORY_URL }],
            sidebar: SIDEBAR,
        }),
        openGraphImages,
    ],
});
