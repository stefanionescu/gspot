import { promisify } from 'node:util';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';
import { execFile } from 'node:child_process';
import type { OpenGraphCard, OpenGraphAssets } from '#docs/types/pages.ts';
import { mkdirSync, existsSync, readdirSync, readFileSync } from 'node:fs';

import {
    OPEN_GRAPH,
    HTML_ESCAPES,
    CANVAS_COLOR,
    OPEN_GRAPH_CODE,
    OPEN_GRAPH_TABS,
    OPEN_GRAPH_MARKUP,
    OPEN_GRAPH_HEADING,
    OPEN_GRAPH_LINE_BREAK,
    OPEN_GRAPH_IMAGE_META,
    HTML_SPECIAL_CHARACTER,
} from '#docs/config/site.ts';

const ART_FOLDER = new URL('assets/art/', import.meta.url);
const PLAYWRIGHT_CLI = fileURLToPath(new URL('../node_modules/playwright/cli.js', import.meta.url));
const SANS_FONT = new URL(
    '../node_modules/@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2',
    import.meta.url,
);

/**
Select the tile and the code line of a page from its path: an integration page shows its stack, a feature page its
feature, a release entry its version, and every other page the mark tile. Each tile render loads once, as a data URL.
*/
function selectCardTopic(file: string, assets: OpenGraphAssets): { artUrl: string; code: string } {
    const [topic = '', version] = file.split('/').filter((segment) => segment !== 'index.html');
    const stackTile = `tile-${topic}.png`;
    const featureTile = `feature-${topic}.jpg`;
    const isIntegration = existsSync(new URL(stackTile, ART_FOLDER));
    const art = [stackTile, featureTile].find((tile) => existsSync(new URL(tile, ART_FOLDER))) ?? 'mark-tile.png';
    const artUrl =
        assets.art.get(art) ??
        `data:image/${art.endsWith('.png') ? 'png' : 'jpeg'};base64,${readFileSync(new URL(art, ART_FOLDER)).toString('base64')}`;
    assets.art.set(art, artUrl);
    if (isIntegration) return { artUrl, code: OPEN_GRAPH_CODE.integration.replace('<slug>', () => topic) };
    if (topic === 'changelog' && version !== undefined)
        return { artUrl, code: OPEN_GRAPH_CODE.release.replace('<version>', () => version) };
    return { artUrl, code: OPEN_GRAPH_CODE.page };
}

/**
Plan the card of a built page: its H1 and a code line on the left, and the tile of its topic on the right, on the
canvas. The H1 keeps the escaped text of the built page. A page whose `og:image` lies outside the Open Graph folder
gets no card.
*/
function planCard(dist: URL, file: string, assets: OpenGraphAssets): OpenGraphCard | undefined {
    const html = readFileSync(new URL(file, dist), 'utf8');
    const image = OPEN_GRAPH_IMAGE_META.exec(html)?.groups?.['url'];
    if (image === undefined || !new URL(image).pathname.startsWith(OPEN_GRAPH.folder)) return undefined;
    const heading = OPEN_GRAPH_HEADING.exec(html)?.groups?.['heading'];
    if (heading === undefined) throw new Error(`The page ${file} has an Open Graph image and no H1.`);
    const { artUrl, code } = selectCardTopic(file, assets);
    const lines = heading
        .split(OPEN_GRAPH_LINE_BREAK)
        .map((line) => line.replaceAll(OPEN_GRAPH_MARKUP, '').trim())
        .filter((line) => line !== '');
    return {
        output: new URL(`.${new URL(image).pathname}`, dist),
        html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
@font-face { font-family: 'Schibsted Grotesk'; font-weight: 400 900; src: url(${assets.font}) format('woff2'); }
html, body { margin: 0; background: ${CANVAS_COLOR}; }
body { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: 48px; align-items: center;
  box-sizing: border-box; width: ${String(OPEN_GRAPH.width)}px; height: ${String(OPEN_GRAPH.height)}px; padding: 0 88px; }
h1 { margin: 0; padding-bottom: 0.1em; font: 500 72px / 1.06 'Schibsted Grotesk', sans-serif; letter-spacing: -0.04em;
  background: linear-gradient(to bottom, #fff, rgb(255 255 255 / 55%)); background-clip: text; color: transparent; }
code { display: inline-block; margin-top: 40px; padding: 14px 22px; border: 1px solid rgb(255 255 255 / 10%);
  border-radius: 16px; background: color-mix(in srgb, ${CANVAS_COLOR}, #fff 2%); color: rgb(255 255 255 / 92%);
  font: 400 26px / 1.3 ui-monospace, 'SF Mono', Menlo, monospace; white-space: nowrap; }
.tile { position: relative; width: 300px; height: 300px; }
.tile img { position: absolute; top: 50%; left: 50%; width: 513px; translate: -50% -50%; mix-blend-mode: lighten; }
</style></head><body><div><h1>${lines.join('<br>')}</h1><code>${code.replaceAll(HTML_SPECIAL_CHARACTER, (character) => HTML_ESCAPES[character] ?? character)}</code></div>
<div class="tile"><img alt="" src="${artUrl}"></div></body></html>`,
    };
}

/**
Draw the Open Graph image of each built page with one Chromium and a few tabs, which each take the next card when they
finish one. Chromium installs first, as Playwright pins it.
*/
async function writeOpenGraphImages({ dir }: { dir: URL }): Promise<void> {
    const assets: OpenGraphAssets = {
        font: `data:font/woff2;base64,${readFileSync(SANS_FONT).toString('base64')}`,
        art: new Map(),
    };
    const cards = readdirSync(dir, { recursive: true, encoding: 'utf8' })
        .filter((file) => file.endsWith('.html'))
        .flatMap((file) => planCard(dir, file, assets) ?? []);
    if (cards.length === 0) return;
    mkdirSync(new URL(`.${OPEN_GRAPH.folder}`, dir), { recursive: true });
    await promisify(execFile)(process.execPath, [PLAYWRIGHT_CLI, 'install', '--only-shell', 'chromium']);
    const browser = await chromium.launch();
    try {
        const queue = cards.values();
        await Promise.all(
            Array.from({ length: OPEN_GRAPH_TABS }, async () => {
                const tab = await browser.newPage({ viewport: { width: OPEN_GRAPH.width, height: OPEN_GRAPH.height } });
                for (const { output, html } of queue) {
                    await tab.setContent(html, { waitUntil: 'load' });
                    await tab.evaluate(async () => document.fonts.ready);
                    await tab.screenshot({ path: fileURLToPath(output) });
                }
            }),
        );
    } finally {
        await browser.close();
    }
}

/**
Write an Open Graph image for each built page that names one in the Open Graph folder.
*/
export const openGraphImages: AstroIntegration = {
    name: 'gspot-open-graph',
    hooks: { 'astro:build:done': writeOpenGraphImages },
};
