import type { Page } from 'playwright';
import type { PageFailure } from '#docs/types/pages.ts';
import { fromMarkdown } from 'mdast-util-from-markdown';
import cliPackage from '#cli-package' with { type: 'json' };

export type PageIndex = Map<string, { ids: Set<string>; links: Set<string>; title: string; description: string }>;
type MarkdownNode = ReturnType<typeof fromMarkdown>['children'][number];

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
    const alternate = await page.locator('link[rel="alternate"][type="text/markdown"]').getAttribute('href');
    const response = await page.request.get(new URL(destination, page.url()).href);
    const headings = response.ok() ? readMarkdown(await response.text(), links) : 0;
    if (headings === 1 && alternate === destination) return [];
    return [
        {
            rule: 'markdown',
            selector: 'link[rel="alternate"]',
            text: destination,
            measure: `Link ${alternate ?? 'missing'}, status ${response.status()}, ${headings} titles.`,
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
    const fields = [
        ['canonical', data.canonical, canonical],
        ['socialUrl', data.socialUrl, canonical],
        ['socialTitle', data.socialTitle, data.socialTitle[0]],
        ['socialDescription', data.socialDescription, data.description[0]],
        ['description', data.description, data.description[0]],
    ] as const;
    const required: Record<string, boolean> = {
        title: data.title !== '',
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
