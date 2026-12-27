import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { SIDEBAR } from '#docs/config/site.ts';
import { CHANGELOG_URL } from '#docs/config/frame.ts';
import cliPackage from '#cli-package' with { type: 'json' };
import { CHANGELOG_PAGES } from '#docs/config/changelog.ts';
import { MARKDOWN_FILE } from '#docs/config/markdown-copies.ts';
import { LLMS_OPENING, REFERENCE_INDEX } from '#docs/config/setup.ts';

export const GET: APIRoute = async () => {
    const entries = await getCollection('docs');
    const lines = new Map(
        entries.map(({ id, data }) => {
            const line = `- [${data.title}](${cliPackage.homepage}/${id.replace(REFERENCE_INDEX, '')}/${MARKDOWN_FILE})`;
            return [id, data.description === undefined ? line : `${line} — ${data.description}`];
        }),
    );
    const allIds = lines.keys().toArray();
    const sections = SIDEBAR.map(({ label, items }) => {
        const ids = items
            .flatMap((entry) => ('items' in entry ? entry.items.map(({ slug }) => slug) : [entry.slug]))
            .flatMap((id) => {
                if (!REFERENCE_INDEX.test(id)) return [id];
                const folder = id.replace(REFERENCE_INDEX, '/');
                const pages = allIds.filter((page) => page.startsWith(folder) && page !== id);
                return [id, ...pages.toSorted()];
            });
        const links = ids.map((id) => {
            const line = lines.get(id);
            if (line === undefined) throw new Error(`The sidebar repeats or cannot find ${id} in llms.txt.`);
            lines.delete(id);
            return line;
        });
        return [`## ${label}`, '', ...links].join('\n');
    });
    if (lines.size > 0)
        throw new Error(`The sidebar of llms.txt leaves out these pages:\n${lines.keys().toArray().join('\n')}`);
    const changelog = `## ${CHANGELOG_PAGES.title}\n\n- [${CHANGELOG_PAGES.title}](${cliPackage.homepage}${CHANGELOG_URL}${MARKDOWN_FILE}) — ${CHANGELOG_PAGES.description}`;
    return new Response(`${[LLMS_OPENING, ...sections, changelog].join('\n\n')}\n`);
};
