import { promisify } from 'node:util';
import sitemap from '@astrojs/sitemap';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';
import { execFile } from 'node:child_process';
import { PAGE_SOURCES, SOURCE_GROUP, GIT_LOG_BYTES, SOURCE_PATTERN_SPECIAL } from '#docs/config/site.ts';

/**
Read when each file of the repository last changed, from one pass over the Git log, newest commit first. A file maps to
the commit time of the newest commit that touched it.
*/
async function readFileTimes(root: URL): Promise<Map<string, number>> {
    const { stdout } = await promisify(execFile)('git', ['log', '--no-renames', '--format=%x00%cI', '--name-only'], {
        cwd: fileURLToPath(root),
        maxBuffer: GIT_LOG_BYTES,
    });
    const times = new Map<string, number>();
    for (const commit of stdout.split('\0').slice(1)) {
        const [date = '', ...files] = commit.split('\n');
        for (const file of files) if (file !== '' && !times.has(file)) times.set(file, Date.parse(date));
    }
    return times;
}

/**
Find the time of the newest commit that changed a source of the page at `pathname`. The first route of PAGE_SOURCES that
matches the path names the sources, with each `<group>` replaced by what the route captured. A source matches a file by
its path, a folder by the paths under it, and `*` by one folder name.
*/
function findPageTime(pathname: string, times: ReadonlyMap<string, number>): number | undefined {
    const [match] = PAGE_SOURCES.flatMap(({ route, sources }) => {
        const found = route.exec(pathname);
        return found === null ? [] : [{ found, sources }];
    });
    if (match === undefined) throw new Error(`No route of PAGE_SOURCES matches the page ${pathname}.`);
    const patterns = match.sources.map((source) => {
        const path = source
            .replaceAll(SOURCE_GROUP, (group, name: string) => {
                const value = match.found.groups?.[name];
                if (value === undefined) throw new Error(`The route of ${pathname} captures no ${group}.`);
                return value;
            })
            .replaceAll(SOURCE_PATTERN_SPECIAL, String.raw`\$&`)
            .replaceAll('*', '[^/]+');
        return `^${path}${source.endsWith('/') ? '' : '$'}`;
    });
    const pattern = new RegExp(patterns.join('|'), 'u');
    const changes = times
        .entries()
        .filter(([file]) => pattern.test(file))
        .map(([, time]) => time)
        .toArray();
    return changes.length === 0 ? undefined : Math.max(...changes);
}

/**
The sitemap, with the date of each page: the last commit that changed its content, its page component and config, or
the CLI sources that a generated reference page reads. A page whose sources no commit changed yet has no date.

@param root the root folder of the repository
*/
export function buildSitemap(root: URL): AstroIntegration {
    let times: Promise<Map<string, number>> | undefined;
    return sitemap({
        async serialize(page) {
            times ??= readFileTimes(root);
            const time = findPageTime(new URL(page.url).pathname, await times);
            return time === undefined ? page : { ...page, lastmod: new Date(time).toISOString() };
        },
    });
}
