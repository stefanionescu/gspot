import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import cliPackage from '#cli-package' with { type: 'json' };
import { DOCS_ROUTES, compareText } from '@gspothq/cli/reference';
import { LLMS_OPENING, LLMS_SECTIONS, REFERENCE_INDEX } from '#docs/config/setup.ts';

/**
Serve llms.txt: what gspot is, the runbook that sets it up, and one line for each docs page. A reference page under the
folder of another, such as the page of one configuration, is left to the list on that page.
*/
export const GET: APIRoute = async () => {
    const reference = DOCS_ROUTES.reference.slice(1);
    const entries = await getCollection('docs');
    const pages = entries
        .filter(
            ({ id }) =>
                !id.startsWith(reference) || !id.slice(reference.length).includes('/') || REFERENCE_INDEX.test(id),
        )
        .map(({ id, data }) => {
            const path = id.replace(REFERENCE_INDEX, '');
            const line = `- [${data.title}](${cliPackage.homepage}/${path}/)`;
            return { id, line: data.description === undefined ? line : `${line}: ${data.description}` };
        })
        .toSorted((first, second) => compareText(first.id, second.id));
    const sections = Object.entries({
        [LLMS_SECTIONS.guides]: pages.filter(({ id }) => !id.startsWith(reference)),
        [LLMS_SECTIONS.reference]: pages.filter(({ id }) => id.startsWith(reference)),
    }).map(([title, entries]) => [`## ${title}`, '', ...entries.map(({ line }) => line)].join('\n'));
    return new Response(`${[LLMS_OPENING, ...sections].join('\n\n')}\n`);
};
