import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { SIDEBAR } from '#docs/config/site.ts';
import { compareText } from '@gspothq/cli/reference';
import { CHANGELOG_URL } from '#docs/config/frame.ts';
import cliPackage from '#cli-package' with { type: 'json' };
import { CHANGELOG_PAGES } from '#docs/config/changelog.ts';
import { MARKDOWN_EXTENSION } from '#docs/config/markdown-copies.ts';
import { LLMS_OPENING, REFERENCE_INDEX } from '#docs/config/setup.ts';

/**
Serve llms.txt: what gspot is, when to use it, the runbook that sets it up, and one line for each docs page, in the order
and the groups of the sidebar, then the changelog. Each line links the Markdown copy of its page. The pages under the
folder of a reference page, such as the page of each configuration, follow that page.
*/
export const GET: APIRoute = async () => {
    const entries = await getCollection('docs');
    const lines = new Map(
        entries.map(({ id, data }) => {
            const line = `- [${data.title}](${cliPackage.homepage}/${id.replace(REFERENCE_INDEX, '')}${MARKDOWN_EXTENSION})`;
            return [id, data.description === undefined ? line : `${line}: ${data.description}`];
        }),
    );
    const sections = SIDEBAR.map(({ label, items }) => {
        const ids = items
            .flatMap((entry) => ('items' in entry ? entry.items.map(({ slug }) => slug) : [entry.slug]))
            .flatMap((id) => {
                const folder = id.replace(REFERENCE_INDEX, '/');
                const pages = entries
                    .map((entry) => entry.id)
                    .filter((page) => REFERENCE_INDEX.test(id) && page.startsWith(folder) && page !== id);
                return [id, ...pages.toSorted(compareText)];
            });
        return [`## ${label}`, '', ...ids.map((id) => lines.get(id))].join('\n');
    });
    const listed = sections.join('\n');
    const missing = lines
        .values()
        .filter((line) => !listed.includes(line))
        .toArray();
    if (missing.length > 0)
        throw new Error(`The sidebar of llms.txt leaves out these docs pages:\n${missing.join('\n')}`);
    const changelog = `## ${CHANGELOG_PAGES.title}\n\n- [${CHANGELOG_PAGES.title}](${cliPackage.homepage}${CHANGELOG_URL.slice(0, -1)}${MARKDOWN_EXTENSION}): ${CHANGELOG_PAGES.description}`;
    return new Response(`${[LLMS_OPENING, ...sections, changelog].join('\n\n')}\n`);
};
