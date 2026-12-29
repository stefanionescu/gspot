import { decodeXML } from 'entities';
import { SITEMAP_LOCATION } from '#cli/config/parsers/formats.ts';
import type { SitemapLocation } from '#cli/types/parsers/formats.ts';

function parseSitemapUrl(value: string): URL | undefined {
    const url = URL.parse(value);
    if (url === null) return undefined;
    try {
        decodeURIComponent(url.pathname);
        return url;
    } catch (error) {
        if (error instanceof URIError) return undefined;
        throw error;
    }
}

/**
List the `<loc>` values of a sitemap, each with the offset of its element. A value that is not an absolute URL with
valid escapes has no `url`.
*/
export function listSitemapLocations(text: string): SitemapLocation[] {
    return Array.from(text.matchAll(SITEMAP_LOCATION), (match) => {
        const value = decodeXML(match.groups?.['cdata'] ?? match.groups?.['url'] ?? '').trim();
        return { value, url: parseSitemapUrl(value), offset: match.index };
    });
}
