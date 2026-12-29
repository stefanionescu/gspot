// Opens each page of the built docs site at phone, tablet, and desktop widths, and fails on layout, image, request, and
// console failures. The docs:audit task runs it on Bun after it builds the site.
import { once } from 'node:events';
import { parseArgs } from 'node:util';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';
import { checkExamples } from './examples.ts';
import { buildPageScript } from './page-checks.ts';
import { checkInteractions } from './interactions.ts';
import type { PageFailure } from '#docs/types/pages.ts';
import { spawn, type ChildProcess } from 'node:child_process';
import { chromium, type Page, type Browser } from 'playwright';
import { checkLinks, checkContent, type PageIndex } from './content.ts';
import { rmSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const DOCS_FOLDER = new URL('../', import.meta.url);
const AUDIT_FOLDER = new URL('.audit/', DOCS_FOLDER);
const BUILD_FOLDER = new URL('dist/', DOCS_FOLDER);
const CHROME_MISSING = 'is not found';
const EXCERPT_LENGTH = 80;
const FIRST_ERROR_STATUS = 400;
const HOST = '127.0.0.1';
const LOCATION = /<loc>([^<]+)<\/loc>/gu;
const MISSING_ROUTE = '/audit-missing-page/';
const MISSING_STATUS = 404;
const OK_STATUS = 200;
const POLL_MILLISECONDS = 250;
// Four pages at once keep the run short without starving the server or the browser.
const POOL_SIZE = 4;
const SERVER_TIMEOUT_MILLISECONDS = 60_000;
const SIGNAL_EXIT_CODES = { SIGINT: 130, SIGTERM: 143 } as const;
const TEXT_MINIMUM = 14;
const VIEWPORTS = {
    390: { height: 844, isTouch: true, target: 44 },
    768: { height: 1024, isTouch: true, target: 44 },
    1024: { height: 768, isTouch: false, target: 24 },
    1440: { height: 900, isTouch: false, target: 24 },
} as const;

type Width = keyof typeof VIEWPORTS;
type Job = { route: string; width: Width; status: number };
type PageEvents = { statuses: Map<string, number>; messages: Array<{ text: string; source: string }> };
type Failure = PageFailure & { route: string; width: Width };

function readRoutes(pages: string | undefined): string[] {
    if (pages !== undefined) return pages.split(',');
    const index = readFileSync(new URL('sitemap-index.xml', BUILD_FOLDER), 'utf8');
    const routes = index.matchAll(LOCATION).flatMap(([, sitemap = '']) =>
        readFileSync(new URL(`.${new URL(sitemap).pathname}`, BUILD_FOLDER), 'utf8')
            .matchAll(LOCATION)
            .map(([, page = '']) => new URL(page).pathname),
    );
    return [...routes, MISSING_ROUTE];
}

function selectWidths(option: string | undefined): Width[] {
    const supported = Object.keys(VIEWPORTS).map(Number);
    const widths = option === undefined ? supported : option.split(',').map(Number);
    const selected = widths.filter((width): width is Width => supported.includes(width));
    if (selected.length !== widths.length) throw new Error(`--widths takes a comma list of ${supported.join(', ')}.`);
    return selected;
}

async function launchBrowser(): Promise<Browser> {
    try {
        return await chromium.launch({ channel: 'chrome' });
    } catch (error) {
        if (!(error instanceof Error) || !error.message.includes(CHROME_MISSING)) throw error;
        return await chromium.launch();
    }
}

function watchPage(page: Page): PageEvents {
    const events: PageEvents = { statuses: new Map(), messages: [] };
    page.on('response', (response) => {
        if (response.status() >= FIRST_ERROR_STATUS) events.statuses.set(response.url(), response.status());
    });
    page.on('console', (message) => {
        if (message.type() === 'error') events.messages.push({ text: message.text(), source: message.location().url });
    });
    page.on('pageerror', (error) => {
        events.messages.push({ text: error.message, source: '' });
    });
    return events;
}

/**
List the requests of a page that failed, the page itself left out, and its console errors. A console error about a
failed request repeats that request, so the list leaves it out.
*/
function listEventFailures({ statuses, messages }: PageEvents, pageUrl: string | undefined): PageFailure[] {
    return [
        ...statuses
            .entries()
            .filter(([address]) => address !== pageUrl)
            .map(([address, code]): PageFailure => ({
                rule: 'bad-status',
                selector: '',
                text: address,
                measure: `status ${String(code)}`,
            })),
        ...messages
            .filter(({ source }) => !statuses.has(source))
            .map(({ text, source }): PageFailure => ({ rule: 'console-error', selector: '', text, measure: source })),
    ];
}

async function auditPage(job: Job, browser: Browser, origin: string, index: PageIndex | undefined): Promise<Failure[]> {
    const { height, isTouch, target } = VIEWPORTS[job.width];
    // Chrome fails to capture a full page that shares its window with other pages, and each context opens a window.
    const context = await browser.newContext({
        viewport: { width: job.width, height },
        isMobile: isTouch,
        hasTouch: isTouch,
        reducedMotion: 'reduce',
    });
    try {
        const page = await context.newPage();
        const events = watchPage(page);
        const url = new URL(job.route, origin).href;
        const response = await page.goto(url, { waitUntil: 'networkidle' });
        const found = await page.evaluate<PageFailure[]>(buildPageScript({ target, text: TEXT_MINIMUM }));
        const name = job.route.replaceAll(/^\/|\/$/gu, '');
        const path = fileURLToPath(new URL(`${String(job.width)}/${name === '' ? 'index' : name}.png`, AUDIT_FOLDER));
        await page.screenshot({ path, fullPage: true, animations: 'disabled' });
        const status = response?.status() ?? 0;
        if (status !== job.status) {
            const measure = `Expected status ${String(job.status)}. Got ${String(status)}.`;
            return [{ route: job.route, width: job.width, rule: 'bad-status', selector: '', text: url, measure }];
        }
        const failures: PageFailure[] = [
            ...found,
            ...(index === undefined ? [] : await checkContent(page, job.route, index)),
            ...(await checkInteractions(page, job.route)),
            ...listEventFailures(events, response?.url()),
        ];
        return failures.map((failure) => ({ ...failure, route: job.route, width: job.width }));
    } finally {
        await context.close();
    }
}

async function auditJobs(jobs: Job[], browser: Browser, origin: string): Promise<Failure[]> {
    const results: Failure[][] = [];
    const pages: PageIndex = new Map();
    const width = jobs[0]?.width;
    if (width === undefined) throw new Error('Select a page and a width to audit.');
    const queue = jobs.entries().toArray();
    const auditNext = async (): Promise<void> => {
        const entry = queue.shift();
        if (entry === undefined) return;
        const [index, job] = entry;
        const content = job.width === width && job.status === OK_STATUS ? pages : undefined;
        results[index] = await auditPage(job, browser, origin, content).catch((error: unknown) => {
            throw new Error(`The audit of ${job.route} at ${String(job.width)} px failed.`, { cause: error });
        });
        await auditNext();
    };
    await Promise.all(Array.from({ length: POOL_SIZE }, async () => auditNext()));
    const files = readdirSync(BUILD_FOLDER, { recursive: true, encoding: 'utf8', withFileTypes: true });
    const targets = new Set(readRoutes(undefined));
    targets.delete(MISSING_ROUTE);
    for (const file of files)
        if (file.isFile())
            targets.add(
                `/${relative(fileURLToPath(BUILD_FOLDER), join(file.parentPath, file.name)).replaceAll('\\', '/')}`,
            );
    const links = checkLinks(pages, targets);
    return [...results.flat(), ...links.map((failure) => ({ ...failure, width }))];
}

async function auditSite(origin: string, routes: string[], widths: Width[]): Promise<Failure[]> {
    const browser = await launchBrowser();
    const jobs = routes.flatMap((route) =>
        widths.map((width) => ({ route, width, status: route === MISSING_ROUTE ? MISSING_STATUS : OK_STATUS })),
    );
    try {
        return await auditJobs(jobs, browser, origin);
    } finally {
        await browser.close();
    }
}

async function reservePort(): Promise<number> {
    const server = createServer().listen(0, HOST);
    await once(server, 'listening');
    const address = server.address();
    await once(server.close(), 'close');
    if (address === null || typeof address === 'string') throw new Error('The free port search found no TCP port.');
    return address.port;
}

async function waitForServer(origin: string, server: ChildProcess, output: string[]): Promise<void> {
    const deadline = Date.now() + SERVER_TIMEOUT_MILLISECONDS;
    while (server.exitCode === null && Date.now() < deadline) {
        const isUp = await fetch(origin, { method: 'HEAD' })
            .then(() => true)
            .catch(() => false);
        if (isUp) return;
        await Bun.sleep(POLL_MILLISECONDS);
    }
    throw new Error(`The wrangler dev server did not answer at ${origin}:\n${output.join('')}`);
}

/**
Serve the build with `wrangler dev`, so that the audit sees the 404 page and the headers that Cloudflare serves. The
server runs in its own process group, and every exit path stops that group.
*/
async function auditServedSite(routes: string[], widths: Width[]): Promise<Failure[]> {
    const port = await reservePort();
    const origin = `http://${HOST}:${String(port)}`;
    const devArguments = ['dev', '--ip', HOST, '--port', String(port), '--show-interactive-dev-session=false'];
    const wrangler = Bun.which('wrangler');
    if (wrangler === null) throw new Error('The audit needs wrangler on the PATH. Run it with mise run docs:audit.');
    const server = spawn(wrangler, devArguments, {
        cwd: fileURLToPath(DOCS_FOLDER),
        detached: true,
        stdio: ['ignore', 'pipe', 'pipe'],
    });
    const output: string[] = [];
    for (const stream of [server.stdout, server.stderr])
        stream.on('data', (chunk) => {
            output.push(String(chunk));
        });
    await once(server, 'spawn');
    if (server.pid === undefined) throw new Error('The wrangler dev process started without a process ID.');
    const group = -server.pid;
    const stopOnSignal = (signal: keyof typeof SIGNAL_EXIT_CODES): void => {
        const code = SIGNAL_EXIT_CODES[signal];
        process.kill(group, 'SIGTERM');
        process.exit(code);
    };
    process.once('SIGINT', stopOnSignal).once('SIGTERM', stopOnSignal);
    try {
        await waitForServer(origin, server, output);
        return await auditSite(origin, routes, widths);
    } finally {
        process.off('SIGINT', stopOnSignal).off('SIGTERM', stopOnSignal);
        if (server.exitCode === null) {
            process.kill(group, 'SIGTERM');
            await once(server, 'exit');
        }
    }
}

function formatReport(failures: Failure[], routes: string[], widths: Width[]): string {
    const counts = routes.map((route) => {
        const cells = widths.map((width) =>
            String(failures.filter((failure) => failure.route === route && failure.width === width).length),
        );
        return `| ${[route, ...cells].join(' | ')} |`;
    });
    const rows = failures.map(({ route, width, rule, selector, text, measure }) => {
        const excerpt = text.replaceAll(/\s+/gu, ' ').trim().slice(0, EXCERPT_LENGTH);
        const cells = [route, String(width), rule, selector, excerpt, measure];
        const escaped = cells.map((cell) => cell.replaceAll('|', String.raw`\|`));
        return `| ${escaped.join(' | ')} |`;
    });
    return [
        '# Site audit',
        '',
        `${String(failures.length)} failures on ${String(routes.length)} pages at ${widths.join(', ')} px.`,
        '',
        `| Page | ${widths.join(' | ')} |`,
        `| --- |${' --- |'.repeat(widths.length)}`,
        ...counts,
        '',
        '## Failures',
        '',
        '| Page | Width | Rule | Element | Text | Measure |',
        '| --- | --- | --- | --- | --- | --- |',
        ...rows,
        '',
    ].join('\n');
}

function printSummary(failures: Failure[], routes: string[], widths: Width[]): void {
    const rules = Map.groupBy(failures, ({ rule }) => rule)
        .entries()
        .map(([rule, list]) => `  ${rule}: ${String(list.length)}`);
    const counts = widths.map(
        (width) => `${String(width)} px: ${String(failures.filter((failure) => failure.width === width).length)}`,
    );
    const lines = [
        `Audited ${String(routes.length)} pages at ${widths.join(', ')} px: ${String(failures.length)} failures.`,
        ...rules,
        `  ${counts.join(', ')}`,
        `Report: ${fileURLToPath(new URL('report.md', AUDIT_FOLDER))}`,
    ];
    process.stdout.write(`${lines.join('\n')}\n`);
}

const { values } = parseArgs({
    options: { base: { type: 'string' }, pages: { type: 'string' }, widths: { type: 'string' } },
});
await checkExamples();
const routes = readRoutes(values.pages);
const widths = selectWidths(values.widths);
rmSync(AUDIT_FOLDER, { recursive: true, force: true });
const failures =
    values.base === undefined ? await auditServedSite(routes, widths) : await auditSite(values.base, routes, widths);
mkdirSync(AUDIT_FOLDER, { recursive: true });
writeFileSync(new URL('report.md', AUDIT_FOLDER), formatReport(failures, routes, widths));
printSummary(failures, routes, widths);
process.exitCode = failures.length > 0 ? 1 : 0;
