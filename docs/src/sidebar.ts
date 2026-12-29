import type { SidebarEntry, SidebarPlace } from '#docs/types/pages.ts';

/**
Find the link for the current page. A reference detail page shares the link of its closest index.

@param sidebar the sections and links from Starlight
@param pathname the page path, such as `/docs/quickstart/`
*/
export function findSidebarPlace(sidebar: readonly SidebarEntry[], pathname: string): SidebarPlace | undefined {
    const links = sidebar.flatMap((section) => {
        if (section.type !== 'group') return [];
        return section.entries.flatMap((entry) =>
            entry.type === 'link' ? [{ href: entry.href, section: section.label }] : [],
        );
    });
    const [place] = links
        .filter(({ href }) => pathname.startsWith(href))
        .toSorted((first, second) => second.href.length - first.href.length);
    if (place === undefined) return undefined;
    return { ...place, state: place.href === pathname ? 'page' : 'true' };
}
