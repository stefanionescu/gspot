// Tells the search engines that take IndexNow pings, such as Bing, that the pages of the sitemap changed. The
// docs:deploy task runs it on Bun after wrangler deploys the built site.
import { readFileSync } from 'node:fs';

const BUILD_FOLDER = new URL('../dist/', import.meta.url);
const ENDPOINT = 'https://api.indexnow.org/indexnow';
// The key file holds the key, and IndexNow fetches it from the site to check that the ping comes from its owner.
const KEY_FILE = 'indexnow.txt';
const LOCATION = /<loc>([^<]+)<\/loc>/gu;
const TIMEOUT_MILLISECONDS = 30_000;

/**
Send the pages of the built sitemap to IndexNow, which shares them with the search engines that take part.
*/
async function pingIndexNow(): Promise<void> {
    const index = readFileSync(new URL('sitemap-index.xml', BUILD_FOLDER), 'utf8');
    const urls = index
        .matchAll(LOCATION)
        .flatMap(([, sitemap = '']) =>
            readFileSync(new URL(`.${new URL(sitemap).pathname}`, BUILD_FOLDER), 'utf8')
                .matchAll(LOCATION)
                .map(([, page = '']) => page),
        )
        .toArray();
    const [first] = urls;
    if (first === undefined) throw new Error('The built sitemap lists no page.');
    const key = readFileSync(new URL(KEY_FILE, BUILD_FOLDER), 'utf8').trim();
    const body = { host: new URL(first).host, key, keyLocation: new URL(`/${KEY_FILE}`, first).href, urlList: urls };
    const response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MILLISECONDS),
    });
    if (!response.ok)
        throw new Error(
            `IndexNow answered ${String(response.status)} ${response.statusText}: ${await response.text()}`,
        );
    process.stdout.write(
        `IndexNow took the ${String(urls.length)} pages of the sitemap: ${String(response.status)}.\n`,
    );
}

await pingIndexNow();
