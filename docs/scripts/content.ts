import type { Page } from 'playwright';
import { DOCS_HOME_URL } from '#docs/config/frame.ts';
import type { PageFailure } from '#docs/types/pages.ts';
import { fromMarkdown } from 'mdast-util-from-markdown';
import cliPackage from '#cli-package' with { type: 'json' };
import { INTEGRATIONS_SECTION } from '#docs/config/home/sections.ts';
import { GUIDE_LINKS, INTEGRATIONS } from '#docs/config/integrations.ts';

export type PageIndex = Map<string, { ids: Set<string>; links: Set<string>; title: string; description: string }>;
type MarkdownNode = ReturnType<typeof fromMarkdown>['children'][number];

const INTEGRATION_TARGETS = [
    { heading: 'Languages', label: 'SQL', site: '/sql/', guide: '/docs/sql/' },
    { heading: 'Frameworks and libraries', label: 'Next.js', site: '/nextjs/', guide: '/docs/nextjs/' },
    { heading: 'Databases', label: 'PostgreSQL', site: '/postgres/', guide: '/docs/postgres/' },
    { heading: 'Platforms', label: 'Cloudflare', site: '/cloudflare/', guide: '/docs/cloudflare/' },
    { heading: 'Platforms', label: 'Supabase', site: '/supabase/', guide: '/docs/supabase/' },
    { heading: 'Infrastructure', label: 'Docker', site: '/docker/', guide: '/docs/docker/' },
    { heading: 'Infrastructure', label: 'GitHub Actions', site: '/github-actions/', guide: '/docs/github-actions/' },
];
const NARROW_PHONE_WIDTH = 320;
const SITE = new URL(cliPackage.homepage);

// Links in code examples are text. Only links and definitions in the Markdown tree are destinations.
function readMarkdown(text: string, links: Set<string>): number {
    const { children } = fromMarkdown(text);
    const visit = (node: MarkdownNode): void => {
        if (node.type === 'link' || node.type === 'definition') links.add(node.url);
        if ('children' in node) for (const child of node.children) visit(child);
    };
    for (const child of children) visit(child);
    return children.filter((node) => node.type === 'heading' && node.depth === 1).length;
}

async function auditMarkdown(page: Page, route: string, links: Set<string>): Promise<PageFailure[]> {
    const destination = `${route}index.md`;
    const alternates = await page
        .locator('link[rel="alternate"][type="text/markdown"]')
        .evaluateAll((elements) => elements.map((element) => element.getAttribute('href')));
    const response = await page.request.get(new URL(destination, page.url()).href);
    const headings = response.ok() ? readMarkdown(await response.text(), links) : 0;
    if (headings === 1 && alternates.length === 1 && alternates[0] === destination) return [];
    return [
        {
            rule: 'markdown',
            selector: 'link[rel="alternate"]',
            text: destination,
            measure: `Link ${alternates.join(', ') || 'missing'}, status ${response.status()}, ${headings} titles.`,
        },
    ];
}

function listLinkFailures(
    index: PageIndex,
    routes: Set<string>,
    links: Set<string>,
    route: string,
): Array<PageFailure & { route: string }> {
    const failures: Array<PageFailure & { route: string }> = [];
    const page = new URL(route, SITE);
    for (const link of links) {
        const target = new URL(link, page);
        if (target.origin !== SITE.origin) continue;
        const destination = index.get(target.pathname);
        if (destination === undefined && !routes.has(target.pathname))
            failures.push({ rule: 'link', route, selector: 'href', text: link, measure: 'Unknown page or file.' });
        const id = decodeURIComponent(target.hash.slice(1));
        if (destination && id !== '' && !destination.ids.has(id))
            failures.push({ rule: 'link', route, selector: 'href', text: link, measure: 'Unknown fragment.' });
    }
    return failures;
}

async function checkIntegrationMenu(page: Page): Promise<PageFailure[]> {
    const trigger = page.locator(
        '[popovertarget="site-menu"]:visible, [popovertarget="integrations-panel"]:visible, .docs-menu-button:visible',
    );
    const panel = await trigger.getAttribute('popovertarget');
    const selector = ':popover-open :is(.side-link, .site-menu-integrations a, .panel-integration)';
    const expected =
        panel === 'starlight__sidebar'
            ? GUIDE_LINKS.flatMap(({ links }) => links)
            : INTEGRATIONS.map(({ name, slug }) => ({ label: name, href: `/${slug}/` }));
    await trigger.press('Enter');
    const links = await page
        .locator(selector)
        .evaluateAll((anchors) =>
            anchors
                .filter((link) => link.checkVisibility() && link.tabIndex >= 0 && link.querySelector('svg') !== null)
                .map((link) => ({ label: link.textContent.trim(), href: link.getAttribute('href') })),
        );
    await page.keyboard.press('Escape');
    const failures: PageFailure[] = [];
    if (links.length !== expected.length)
        failures.push({ rule: 'link', selector, text: 'Integrations', measure: 'Missing or repeated menu links.' });
    for (const { label, href } of expected) {
        if (links.find((link) => link.label === label)?.href !== href)
            failures.push({ rule: 'link', selector, text: label, measure: `Expected the menu to open ${href}.` });
    }
    return failures;
}

async function checkIntegrationTargets(page: Page, selector: string, route: string): Promise<PageFailure[]> {
    const failures: PageFailure[] = [];
    const start = page.url();
    for (const { heading, label, site, guide } of INTEGRATION_TARGETS) {
        const href = route === '/' ? site : guide;
        const group = page
            .locator('.integration-group')
            .filter({ has: page.getByRole('heading', { name: heading, exact: true }) });
        const link = group.getByRole('link', { name: label, exact: true });
        if ((await link.count()) !== 1 || (await link.getAttribute('href')) !== href) {
            failures.push({
                rule: 'link',
                selector,
                text: label,
                measure: `Expected one ${href} link under ${heading}.`,
            });
            continue;
        }
        for (const action of ['pointer', 'keyboard']) {
            if (action === 'pointer') await link.locator('svg').click();
            else {
                await link.focus();
                await page.keyboard.press('Enter');
            }
            await page.waitForURL(new URL(href, start).href);
            const title = await page.locator('h1').innerText();
            if (!title.includes(label))
                failures.push({ rule: 'link', selector, text: label, measure: `${action} opened ${title}.` });
            await page.goto(start);
        }
    }
    return failures;
}

async function checkHeroActions(page: Page, route: string): Promise<PageFailure[]> {
    if (route !== '/') return [];
    const viewport = page.viewportSize();
    if (!viewport) throw new Error('The site audit needs a viewport.');
    await page.setViewportSize({ ...viewport, width: NARROW_PHONE_WIDTH });
    const selector = '.hero-actions';
    const isAligned = await page.locator(selector).evaluate((row) => {
        const bounds = row.getBoundingClientRect();
        const link = row.querySelector('.primary');
        const button = row.querySelector('.copy-button');
        if (link?.checkVisibility() !== true || button?.checkVisibility() !== true) return false;
        const quickstart = link.getBoundingClientRect();
        const copy = button.getBoundingClientRect();
        return (
            quickstart.left >= Math.max(0, bounds.left) &&
            quickstart.top === copy.top &&
            quickstart.right < copy.left &&
            copy.right <= Math.min(bounds.right, globalThis.document.documentElement.clientWidth)
        );
    });
    await page.setViewportSize(viewport);
    if (isAligned) return [];
    const measure = `Both buttons must fit on one row at ${String(NARROW_PHONE_WIDTH)} px.`;
    return [{ rule: 'hero-actions', selector, text: 'Quickstart and the agent prompt', measure }];
}

function checkTitles(route: string, title: string, socialTitles: string[]) {
    const name = title.replace(/ \| gspot$/u, '');
    const expected = route.startsWith(DOCS_HOME_URL) ? name : title;
    return {
        title: route === '/' ? title === 'gspot' : name.trim() !== '' && /^[^|\u{B7}]+ \| gspot$/u.test(title),
        socialTitle: socialTitles.length === 1 && socialTitles[0] === expected,
    };
}

function checkIntegrationPage(route: string, heading: string | undefined, title: string, guides: string[]) {
    const integration = INTEGRATIONS.find(({ slug }) => route === `/${slug}/`);
    if (integration === undefined) return {};
    const { name, guide } = integration;
    return {
        integrationTitle: heading === name && title === `${name} | gspot`,
        integrationGuide: guides.length === 1 && guides[0] === `/docs/${guide}/`,
    };
}

export async function checkContent(page: Page, route: string, index: PageIndex): Promise<PageFailure[]> {
    const data = await page.evaluate(() => {
        const page = globalThis.document;
        const read = (selector: string, attribute: string): string[] => {
            const values: string[] = Array.from(
                page.querySelectorAll(selector),
                (node) => node.getAttribute(attribute) ?? '',
            );
            return values;
        };
        return {
            title: page.title.trim(),
            headings: page.querySelectorAll('h1').length,
            heading: page.querySelector('h1')?.textContent.trim(),
            guides: read('.integration-page .page-hero-actions a', 'href'),
            canonical: read('link[rel="canonical"]', 'href'),
            description: read('meta[name="description"]', 'content'),
            socialTitle: read('meta[property="og:title"]', 'content'),
            socialDescription: read('meta[property="og:description"]', 'content'),
            socialUrl: read('meta[property="og:url"]', 'content'),
            links: read('a[href]', 'href'),
            ids: read('[id]', 'id'),
        };
    });
    const ids = new Set(data.ids);
    const links = new Set(data.links);
    index.set(route, { title: data.title, description: data.description[0] ?? '', ids, links });
    const canonical = new URL(route, SITE).href;
    const failures = await auditMarkdown(page, route, links);
    failures.push(...(await checkHeroActions(page, route)));
    const fields = [
        ['canonical', data.canonical, canonical],
        ['socialUrl', data.socialUrl, canonical],
        ['socialDescription', data.socialDescription, data.description[0]],
        ['description', data.description, data.description[0]],
    ] as const;
    const required: Record<string, boolean> = {
        ...checkTitles(route, data.title, data.socialTitle),
        ...checkIntegrationPage(route, data.heading, data.title, data.guides),
        headings: data.headings === 1,
        ids: ids.size === data.ids.length,
    };
    for (const [name, values, expected] of fields) {
        required[name] =
            values.length === 1 && expected !== undefined && expected.trim() !== '' && values[0] === expected;
    }
    for (const [name, valid] of Object.entries(required))
        if (!valid)
            failures.push({
                rule: 'metadata',
                selector: name,
                text: data.title,
                measure: 'Missing, repeated or inconsistent.',
            });
    return failures;
}

export function checkLinks(index: PageIndex, routes: Set<string>): Array<PageFailure & { route: string }> {
    const failures: Array<PageFailure & { route: string }> = [];
    const descriptions = new Set<string>();
    const titles = new Set<string>();
    for (const [route, { links, title, description }] of index) {
        for (const [field, value, seen] of [
            ['title', title, titles],
            ['description', description, descriptions],
        ] as const) {
            if (seen.has(value))
                failures.push({
                    rule: 'metadata',
                    route,
                    selector: field,
                    text: value,
                    measure: `Duplicate ${field}.`,
                });
            seen.add(value);
        }
        failures.push(...listLinkFailures(index, routes, links, route));
    }
    return failures;
}

export async function checkIntegrationLinks(page: Page, route: string): Promise<PageFailure[]> {
    const groups = route === '/' ? INTEGRATIONS_SECTION.groups : GUIDE_LINKS;
    const selector = '.integration-group a[href]';
    const links = await page.locator(selector).evaluateAll((anchors) =>
        anchors
            .filter((link) => link instanceof HTMLAnchorElement && link.tabIndex >= 0 && link.checkVisibility())
            .map((link) => ({
                heading: link.closest('.integration-group')?.querySelector('h3')?.textContent.trim(),
                label: link.textContent.trim(),
                href: link.getAttribute('href'),
                logo: link.querySelector('svg') !== null,
            })),
    );
    const failures = await checkIntegrationMenu(page);
    const expected = groups.flatMap(({ title, links }) => links.map((link) => ({ ...link, heading: title })));
    if (links.length !== expected.length)
        failures.push({
            rule: 'link',
            selector,
            text: 'Integrations',
            measure: `Expected ${String(expected.length)} links, found ${String(links.length)}.`,
        });
    for (const { label, href, logo, heading } of expected) {
        const link = links.find((entry) => entry.label === label && entry.heading === heading);
        if (link?.href !== href || (logo !== undefined && !link.logo))
            failures.push({ rule: 'link', selector, text: label, measure: `The name and logo must link to ${href}.` });
    }
    failures.push(...(await checkIntegrationTargets(page, selector, route)));
    return failures;
}
