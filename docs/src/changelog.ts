import { promisify } from 'node:util';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Loader } from 'astro/loaders';
import { execFile } from 'node:child_process';
import type { Release } from '#docs/types/pages.ts';
import { REPOSITORY_URL } from '#docs/config/site.ts';

import {
    TAG_PREFIX,
    COMMIT_HASH,
    COMMIT_LIST,
    NOTES_HEADING,
    RELEASE_TITLES,
    RELEASE_HEADING,
    SUMMARY_SENTENCES,
    CHANGELOG_LOADER_NAME,
} from '#docs/config/changelog.ts';

/**
Split the text of CHANGELOG.md into its releases, newest first. Each release holds the notes under its `## <version>`
heading, with the headings one level up and each cited commit linked to GitHub.
*/
function splitReleases(text: string): Release[] {
    const headings = text.matchAll(RELEASE_HEADING).toArray();
    return headings.map((heading, index) => {
        const version = heading.groups?.['version'] ?? '';
        const title = RELEASE_TITLES[version];
        if (title === undefined)
            throw new Error(
                `CHANGELOG.md has a section for ${version}, and src/config/changelog.ts gives it no title.`,
            );
        const notes = text.slice(heading.index + heading[0].length, headings[index + 1]?.index).trim();
        const [intro = ''] = notes.split('\n\n', 1);
        const sentences = new Intl.Segmenter('en', { granularity: 'sentence' }).segment(intro.replaceAll('\n', ' '));
        return {
            version,
            title,
            summary: [...sentences]
                .slice(0, SUMMARY_SENTENCES)
                .map(({ segment }) => segment)
                .join('')
                .trim(),
            notes: notes
                .replaceAll(NOTES_HEADING, (_, level: string) => `${level} `)
                .replaceAll(COMMIT_LIST, (list) =>
                    list.replaceAll(COMMIT_HASH, (hash) => `[${hash}](${REPOSITORY_URL}/commit/${hash})`),
                ),
        };
    });
}

/**
Read the date of each release from its `v<version>` tag. A release without a tag yet takes the date of the last commit
that changed CHANGELOG.md.
*/
async function readReleaseDates(folder: string, versions: readonly string[]): Promise<Map<string, string>> {
    const { stdout } = await promisify(execFile)(
        'git',
        ['for-each-ref', '--format=%(refname:short) %(creatordate:short)', `refs/tags/${TAG_PREFIX}*`],
        { cwd: folder },
    );
    const dates = new Map(
        stdout
            .split('\n')
            .filter((line) => line !== '')
            .map((line) => {
                const [tag = '', date = ''] = line.split(' ', 2);
                return [tag.slice(TAG_PREFIX.length), date] as const;
            }),
    );
    if (versions.every((version) => dates.has(version))) return dates;
    const { stdout: lastChange } = await promisify(execFile)(
        'git',
        ['log', '-1', '--format=%cs', '--', 'CHANGELOG.md'],
        {
            cwd: folder,
        },
    );
    if (lastChange.trim() === '') throw new Error('Git holds no commit that changed CHANGELOG.md.');
    for (const version of versions) if (!dates.has(version)) dates.set(version, lastChange.trim());
    return dates;
}

/**
The changelog collection: one entry per release of CHANGELOG.md, with its title, date, summary, and rendered notes.
*/
export const changelogLoader: Loader = {
    name: CHANGELOG_LOADER_NAME,
    async load(context) {
        const folder = new URL('../', context.config.root);
        const releases = splitReleases(readFileSync(new URL('CHANGELOG.md', folder), 'utf8').replaceAll('\r\n', '\n'));
        const dates = await readReleaseDates(
            fileURLToPath(folder),
            releases.map(({ version }) => version),
        );
        context.store.clear();
        await Promise.all(
            releases.map(async ({ version, title, summary, notes }) => {
                const data = await context.parseData({
                    id: version,
                    data: { version, title, summary, date: dates.get(version) ?? '' },
                });
                context.store.set({
                    id: version,
                    data,
                    body: notes,
                    rendered: await context.renderMarkdown(notes),
                    digest: context.generateDigest({ data, notes }),
                });
            }),
        );
    },
};
