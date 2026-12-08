import { DESCRIPTION_META } from '#docs/config/site.ts';
import { defineRouteMiddleware, type StarlightRouteData } from '@astrojs/starlight/route-data';

/**
Leave out a table of contents that lists only the title of the page, which shows "On this page" with no section under
it.
*/
function dropTitleOnlyContents(route: StarlightRouteData): void {
    const [title, ...sections] = route.toc?.items ?? [];
    const isTitleOnly = title?.children.length === 0 && sections.length === 0;
    if (isTitleOnly) route.toc = undefined;
}

/**
Search results and link previews show the description as plain text, so its meta tags lose the backticks of its code.
*/
function removeDescriptionBackticks(route: StarlightRouteData): void {
    for (const { attrs } of route.head) {
        const name = attrs?.['name'] ?? attrs?.['property'];
        if (attrs !== undefined && typeof name === 'string' && DESCRIPTION_META.has(name))
            attrs['content'] = String(attrs['content']).replaceAll('`', '');
    }
}

// Starlight builds the data of each docs page, and this changes it before the page renders.
export const onRequest = defineRouteMiddleware((context) => {
    dropTitleOnlyContents(context.locals.starlightRoute);
    removeDescriptionBackticks(context.locals.starlightRoute);
});
