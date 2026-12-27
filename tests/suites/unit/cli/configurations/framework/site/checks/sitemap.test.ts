import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { pathToFileURL } from 'node:url';
import { writeFile } from 'node:fs/promises';
import { stringify } from '@decimalturn/toml-patch';
import { openSession } from '#cli/engine/session.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { SITE_BUILD } from '#tests/setup/system/programs.ts';
import { fakeToolExecutables } from '#tests/setup/cli/tools.ts';
import { REGEXP_SYNTAX_CHARACTERS } from '#cli/config/system.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { runSandboxCheck, planSandboxCheck } from '#tests/setup/cli/checks.ts';
import { readSitemapUrls } from '#cli/configurations/framework/site/checks/sitemap.ts';
import { ALLOWED_LINKS, INVALID_SITEMAP_URLS } from '#tests/config/configurations/framework/site.ts';

test('a sitemap index supplies the base path for encoded and CDATA page URLs and Lychee remaps', async () => {
    const buildCommand = [...SITE_BUILD, '--copy', 'built=dist'];
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['site'], {
            level: 'all',
            tables: stringify({
                site: { build_command: buildCommand },
                docs: { allowed_urls: { value: ALLOWED_LINKS, reason: 'The help pages are deployed independently.' } },
            }),
        }),
        'built/index.html': '<h1>Home</h1><a href="/docs/guide/">Guide</a>\n',
        'built/guide/index.html': '<h1>Guide</h1>\n',
        'built/sitemap-index.xml':
            '<sitemapindex><sitemap><loc>https://example.com/docs/sitemap-0.xml</loc></sitemap></sitemapindex>\n',
        'built/sitemap-0.xml':
            '<urlset><url><loc><![CDATA[https://example.com/docs/]]></loc></url><url><loc>https://example.com/docs/guide/?a=1&amp;b=2</loc></url></urlset>\n',
    });
    expect(await runSandboxCheck(sandbox.path, 'site/sitemap')).toStrictEqual([]);
    using _pins = fakeToolExecutables(['lychee']);
    const remaps: string[][] = [];
    using _spawn = fakeCommands('lychee', (command, options) => {
        expect(command.filter((_, index) => command[index - 1] === '--exclude')).toStrictEqual(ALLOWED_LINKS);
        const mappings = command.filter((_, index) => command[index - 1] === '--remap');
        const buildUrl = `${pathToFileURL(options.cwd).href}/`;
        const remapped: string[] = [];
        for (const mapping of mappings) {
            const [pattern, target] = mapping.split(' ', 2);
            remapped.push('https://example.com/docs/guide/'.replace(new RegExp(pattern!), () => target!));
        }
        remaps.push(remapped);
        const docsUrl = `${buildUrl}docs/`.replaceAll(REGEXP_SYNTAX_CHARACTERS, String.raw`\$&`);
        expect(mappings[1]).toBe(`^${docsUrl} ${buildUrl}`);
        expect(remaps.at(-1)?.[0]).toBe(`${buildUrl}guide/`);
        return Promise.resolve({ code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 });
    });
    expect(await runSandboxCheck(sandbox.path, 'site/lychee')).toStrictEqual([]);
    expect(remaps).toHaveLength(1);
    await writeFile(
        join(sandbox.path, 'built/sitemap-0.xml'),
        '<urlset><url><loc><![CDATA[https://example.com/docs/]]></loc></url><url><loc>https://example.com/docs/guide/</loc></url><url><loc>https://example.com/docs/missing/</loc></url></urlset>\n',
    );
    const missing = await runSandboxCheck(sandbox.path, 'site/sitemap');
    expect(
        missing.map(({ file, rule, message }) => ({
            file,
            rule,
            message,
        })),
    ).toStrictEqual([
        {
            file: 'dist/sitemap-0.xml',
            rule: 'missing-page',
            message: expect.stringContaining('https://example.com/docs/missing/') as string,
        },
    ]);
});

test.each(INVALID_SITEMAP_URLS)('site/sitemap reports %s as an invalid URL', async (url) => {
    const buildCommand = [...SITE_BUILD, '--copy', 'sitemap.xml=dist/sitemap.xml'];
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['site'], {
            level: 'all',
            tables: `[site]\nbuild_command = ${JSON.stringify(buildCommand)}\n`,
        }),
        'sitemap.xml': `<?xml version="1.0"?>\n<urlset>\n<url><loc>${url}</loc></url>\n</urlset>\n`,
    });
    expect(await runSandboxCheck(sandbox.path, 'site/sitemap')).toStrictEqual([
        expect.objectContaining({
            file: 'dist/sitemap.xml',
            line: 3,
            column: 6,
            rule: 'invalid-url',
            message: expect.stringContaining(url) as string,
        }),
    ]);
});

test('site/sitemap reports a built page that the sitemap leaves out, unless the setting allows it', async () => {
    const buildCommand = [...SITE_BUILD, '--copy', 'built=dist'];
    const tables = `[site]\nbuild_command = ${JSON.stringify(buildCommand)}\n`;
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['site'], { level: 'all', tables }),
        'built/index.html': '<h1>Home</h1>\n',
        'built/extra.html': '<h1>Extra</h1>\n',
        'built/sitemap.xml': '<urlset><url><loc>https://example.com/</loc></url></urlset>\n',
    });
    const findings = await runSandboxCheck(sandbox.path, 'site/sitemap');
    expect(findings.map(({ file, rule }) => ({ file, rule }))).toStrictEqual([
        { file: 'dist/extra.html', rule: 'unlisted-page' },
    ]);
    await writeFile(
        join(sandbox.path, 'gspot.toml'),
        buildSandboxSettings(['site'], {
            level: 'all',
            tables: `${tables}allowed_unlisted_pages = { value = ["extra.html"], reason = "A landing page." }\n`,
        }),
    );
    expect(await runSandboxCheck(sandbox.path, 'site/sitemap')).toStrictEqual([]);
});

test.each(['dist', 'public/out'])('site/sitemap compares page exceptions inside app/%s only', async (buildFolder) => {
    const command = [...SITE_BUILD, '--copy', `built=${buildFolder}`];
    const pages = { value: ['extra.html'], reason: 'Campaign landing page' };
    const site = { build_command: command, build_folder: buildFolder, allowed_unlisted_pages: pages };
    const tables = stringify({ scope: [{ path: 'app', configurations: ['site'], site }] });
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { level: 'all', tables }),
        'app/built/index.html': '<h1>Home</h1>\n',
        'app/built/extra.html': '<h1>Extra</h1>\n',
        'app/built/other.html': '<h1>Other</h1>\n',
        'app/built/sitemap.xml': '<urlset><url><loc>https://example.com/</loc></url></urlset>\n',
    });
    const findings = await runSandboxCheck(sandbox.path, 'site/sitemap');
    expect(findings.map(({ file, rule }) => ({ file, rule }))).toStrictEqual([
        { file: `app/${buildFolder}/other.html`, rule: 'unlisted-page' },
    ]);
});

test.each([
    { name: 'shortest first', paths: ['pages.xml', 'guide/pages.xml'] },
    { name: 'longest first', paths: ['guide/pages.xml', 'pages.xml'] },
])('a sitemap index uses the longest matching path, $name', async ({ paths }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['site'], { level: 'all' }),
        'sitemap.xml':
            '<sitemapindex><sitemap><loc>https://example.com/docs/guide/pages.xml</loc></sitemap></sitemapindex>\n',
        'pages.xml': '<urlset><url><loc>https://example.com/docs/other</loc></url></urlset>\n',
        'guide/pages.xml': '<urlset><url><loc>https://example.com/docs/right</loc></url></urlset>\n',
    });
    using session = await openSession(sandbox.path);
    const planned = planSandboxCheck(session, 'site/sitemap');
    const { urls, base, findings } = readSitemapUrls(sandbox.path, new Set(['sitemap.xml', ...paths]), planned);
    expect(findings).toStrictEqual([]);
    expect(base).toBe('/docs/');
    expect(urls.map((url) => url.href)).toStrictEqual(['https://example.com/docs/right']);
});
