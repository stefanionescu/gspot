import { SIDEBAR_LOGOS, OVERVIEW_LABEL } from '#docs/config/site.ts';
import type { SidebarEntry, SidebarPlace, SidebarTreeLink, SidebarTreeGroup } from '#docs/types/pages.ts';

function buildTreeGroup(
    group: Extract<SidebarEntry, { type: 'group' }>,
    place: SidebarPlace | undefined,
): SidebarTreeGroup {
    const [overview] = group.entries;
    const overviewHref = overview?.type === 'link' ? overview.href : '';
    const hrefs = group.entries.map((entry) => (entry.type === 'link' ? entry.href : ''));
    return {
        type: 'group',
        label: group.label,
        logo: SIDEBAR_LOGOS[overviewHref],
        entries: group.entries,
        isOpen: place !== undefined && hrefs.includes(place.href),
        current: overviewHref === place?.href ? '' : undefined,
    };
}

/**
Find where a page sits in the sidebar: the link of the page itself, or else the longest link that its path starts with,
such as the configurations index for the page of one configuration.

@param sidebar the sidebar of the page, as Starlight builds it
@param pathname the path of the page, such as `/docs/quickstart/`
*/
export function findSidebarPlace(sidebar: readonly SidebarEntry[], pathname: string): SidebarPlace | undefined {
    const places = sidebar.flatMap((section) => {
        const label = section.type === 'group' ? section.label : '';
        const entries =
            section.type === 'group'
                ? section.entries.flatMap((entry) => (entry.type === 'group' ? entry.entries : [entry]))
                : [section];
        return entries.flatMap((entry) => (entry.type === 'link' ? [{ href: entry.href, section: label }] : []));
    });
    const [place] = places
        .filter(({ href }) => pathname.startsWith(href))
        .toSorted((first, second) => second.href.length - first.href.length);
    return place === undefined ? undefined : { ...place, state: place.href === pathname ? 'page' : 'true' };
}

/**
Build the entries of one list of the sidebar tree. In a language group, at depth 1, the first link is the page of the
language: it reads Overview and has no logo, because the group shows the logo of the language.

@param entries the entries of the list, as Starlight builds them
@param depth 0 for the links of a section, 1 for the pages of a language
@param place where the current page sits in the sidebar
*/
export function buildSidebarList(
    entries: readonly SidebarEntry[],
    depth: number,
    place: SidebarPlace | undefined,
): Array<SidebarTreeLink | SidebarTreeGroup> {
    const overviewPosition = depth > 0 ? 0 : -1;
    return entries.map((entry, position) => {
        if (entry.type === 'group') return buildTreeGroup(entry, place);
        const isOverview = position === overviewPosition;
        return {
            type: 'link',
            href: entry.href,
            label: isOverview ? OVERVIEW_LABEL : entry.label,
            logo: isOverview ? undefined : SIDEBAR_LOGOS[entry.href],
            state: entry.href === place?.href ? place.state : undefined,
        };
    });
}
