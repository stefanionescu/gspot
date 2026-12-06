import { sep, normalize } from 'node:path';
import { getTable } from '#cli/settings/tables.ts';
import { LEADING_SLASH } from '#cli/config/system.ts';
import { readBytes } from '#cli/system/files/reads.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import { listSitemapLocations } from '#cli/parsers/formats/sitemap.ts';
import type { SitemapUrls } from '#cli/types/configurations/framework.ts';
import { readSuccessfulBuild } from '#cli/configurations/framework/site/checks/build.ts';
import type { CheckCode, CheckFinding, CheckSession, PlannedCheck } from '#cli/types/engine.ts';

import {
    INDEX_PAGE,
    SITE_RULES,
    SITEMAP_FILE,
    HTML_EXTENSION,
    SITEMAP_EXTENSION,
    SITEMAP_EXPLANATIONS,
    UNLISTED_PAGE_MESSAGE,
} from '#cli/config/configurations/site.ts';

function readSitemapLocations(folder: string, file: string, planned: PlannedCheck): SitemapUrls {
    const urls: URL[] = [];
    const findings: CheckFinding[] = [];
    const text = readBytes(folder, file).toString('utf8');
    for (const { value, url, offset } of listSitemapLocations(text)) {
        if (url === undefined) {
            const buildFolderPath = getTable(planned.scope.settings, 'site').build_folder;
            const sitemapPath = normalize(file);
            findings.push({
                file: `${buildFolderPath}/${sep === '/' ? sitemapPath : sitemapPath.split(sep).join('/')}`,
                ...getPosition(text, offset),
                rule: SITE_RULES.invalidUrl,
                message: `The sitemap lists ${value}, which is not an absolute URL with valid escapes.`,
            });
        } else {
            urls.push(url);
        }
    }
    return { urls, findings };
}

function readSitemapTree(
    file: string,
    tree: {
        folder: string;
        files: ReadonlySet<string>;
        planned: PlannedCheck;
        visited: Set<string>;
        urls: Map<string, URL>;
        findings: CheckFinding[];
        base: string;
    },
): void {
    if (tree.visited.has(file)) return;
    tree.visited.add(file);
    const found = readSitemapLocations(tree.folder, file, tree.planned);
    tree.findings.push(...found.findings);
    for (const url of found.urls) {
        if (!url.pathname.endsWith(SITEMAP_EXTENSION)) {
            tree.urls.set(url.href, url);
            continue;
        }
        const pathname = decodeURIComponent(url.pathname);
        const nested = [...tree.files]
            .filter((path) => pathname.endsWith(`/${path}`))
            .toSorted((left, right) => right.length - left.length)[0];
        if (nested === undefined) continue;
        if (tree.base === '/') tree.base = pathname.slice(0, -nested.length);
        readSitemapTree(nested, tree);
    }
}

function listPossiblePages(pathname: string): [string, ...string[]] {
    const path = decodeURIComponent(pathname).replace(LEADING_SLASH, '');
    if (path === '' || path.endsWith('/')) return [`${path}${INDEX_PAGE}`];
    return path.endsWith(HTML_EXTENSION) ? [path] : [path, `${path}${HTML_EXTENSION}`, `${path}/${INDEX_PAGE}`];
}

async function checkSitemap(session: CheckSession, planned: PlannedCheck): Promise<CheckFinding[]> {
    const build = await readSuccessfulBuild(session, planned);
    const files = new Set(build.files);
    const sitemapFile = [...files].find((file) => SITEMAP_FILE.test(file));
    if (sitemapFile === undefined) return [];
    const { urls, findings, base } = readSitemapUrls(build.folder, files, planned);
    const entries = urls.map((url) => ({
        url,
        pages: listPossiblePages(url.pathname.startsWith(base) ? url.pathname.slice(base.length) : url.pathname),
    }));
    const listed = new Set(entries.flatMap(({ pages }) => pages));
    const isLeftOut = buildPathMatcher(getTable(planned.scope.settings, 'site').allowed_unlisted_pages);
    const missing = entries
        .filter(({ pages }) => pages.every((page) => !files.has(page)))
        .map(({ url }) => {
            const buildFolderPath = getTable(planned.scope.settings, 'site').build_folder;
            const sitemapPath = normalize(sitemapFile);
            return {
                file: `${buildFolderPath}/${sep === '/' ? sitemapPath : sitemapPath.split(sep).join('/')}`,
                line: 1,
                rule: SITE_RULES.missingPage,
                message: `The sitemap lists ${url.href}, and the build wrote no such page.`,
            };
        });
    const unlisted = [...files]
        .filter((path) => {
            if (!path.endsWith(HTML_EXTENSION) || listed.has(path)) return false;
            const buildFolderPath = getTable(planned.scope.settings, 'site').build_folder;
            const pagePath = normalize(path);
            return !isLeftOut(`${buildFolderPath}/${sep === '/' ? pagePath : pagePath.split(sep).join('/')}`);
        })
        .map((path) => {
            const buildFolderPath = getTable(planned.scope.settings, 'site').build_folder;
            const pagePath = normalize(path);
            return {
                file: `${buildFolderPath}/${sep === '/' ? pagePath : pagePath.split(sep).join('/')}`,
                line: 1,
                rule: SITE_RULES.unlistedPage,
                message: UNLISTED_PAGE_MESSAGE,
            };
        });
    return [...findings, ...missing, ...unlisted];
}

export function readSitemapUrls(
    folder: string,
    files: ReadonlySet<string>,
    planned: PlannedCheck,
): SitemapUrls & { base: string } {
    const findings: CheckFinding[] = [];
    const tree = {
        folder,
        files,
        planned,
        visited: new Set<string>(),
        urls: new Map<string, URL>(),
        findings,
        base: '/',
    };
    for (const file of files) if (SITEMAP_FILE.test(file)) readSitemapTree(file, tree);
    return { urls: tree.urls.values().toArray(), findings, base: tree.base };
}

export const SITE_SITEMAP_CHECKS: Readonly<Record<string, CheckCode>> = {
    'site/sitemap': { check: checkSitemap, explanations: SITEMAP_EXPLANATIONS },
};
