import { OPEN_GRAPH } from '#docs/config/site.ts';

/**
Build the URL of the Open Graph image of a page, which the build writes into the Open Graph folder. The home page takes
the image name index, and every other page its path, such as changelog-0.4.9.

@param pathname the path of the page, such as `/docs/quickstart/`
@param site the origin of the site
*/
export function buildSocialImageUrl(pathname: string, site: URL | undefined): string {
    const pathName = pathname
        .split('/')
        .filter((segment) => segment !== '')
        .join('-');
    const imageName = pathName === '' ? 'index' : pathName;
    return new URL(`${OPEN_GRAPH.folder}${imageName}${OPEN_GRAPH.extension}`, site).href;
}
