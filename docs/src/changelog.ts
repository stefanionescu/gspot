import { promisify } from 'node:util';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Loader } from 'astro/loaders';
import { execFile } from 'node:child_process';
import type { Release } from '#docs/types/pages.ts';
import { REPOSITORY_URL } from '#docs/config/site.ts';

import {
    AFTER_DOT,
    CODE_SPAN,
    TAG_PREFIX,
    AFTER_SLASH,
    COMMIT_HASH,
    COMMIT_LIST,
    HTML_ENTITY,
    NOTES_TABLE,
    SENTENCE_END,
    NOTES_HEADING,
    RELEASE_TITLES,
    RELEASE_HEADING,
    SUMMARY_SENTENCES,
    CODE_SEGMENT_LIMIT,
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
        return {
            version,
            title,
            summary: intro.replaceAll('\n', ' ').split(SENTENCE_END).slice(0, SUMMARY_SENTENCES).join(' '),
            notes: notes
                .replaceAll(NOTES_HEADING, (_, level: string) => `${level} `)
                .replaceAll(COMMIT_LIST, (list) =>
                    list.replaceAll(COMMIT_HASH, (hash) => `[${hash}](${REPOSITORY_URL}/commit/${hash})`),
                ),
        };
    });
}

/**
Let the inline code of rendered notes wrap at its spaces and after its slashes, so no name breaks at a hyphen. A piece
that fits a phone line keeps to one line. A longer piece may also break after a dot, and one longer still keeps the
breaks of the browser. Each table sits in a box that scrolls.
*/
function setNotesBreaks(html: string): string {
    return html
        .replaceAll(CODE_SPAN, (_, code: string) => {
            const words = code.split(' ').map((word) => {
                const pieces = word
                    .split(AFTER_SLASH)
                    .flatMap((segment) =>
                        segment.replaceAll(HTML_ENTITY, ' ').length > CODE_SEGMENT_LIMIT
                            ? segment.split(AFTER_DOT)
                            : [segment],
                    );
                return pieces
                    .map((piece) =>
                        piece.replaceAll(HTML_ENTITY, ' ').length > CODE_SEGMENT_LIMIT
                            ? piece
                            : `<span class="code-segment">${piece}</span>`,
                    )
                    .join('<wbr>');
            });
            return `<code>${words.join(' ')}</code>`;
        })
        .replaceAll(NOTES_TABLE, (table) => `<div class="notes-table scroll-fade">${table}</div>`);
}

/**
Read the date of each release from its `v<version>` tag. A release without a tag is not released yet, and has no date.
*/
async function readReleaseDates(folder: string): Promise<Map<string, string>> {
    const { stdout } = await promisify(execFile)(
        'git',
        ['for-each-ref', '--format=%(refname:short) %(creatordate:short)', `refs/tags/${TAG_PREFIX}*`],
        { cwd: folder },
    );
    return new Map(
        stdout
            .split('\n')
            .filter((line) => line !== '')
            .map((line) => {
                const [tag = '', date = ''] = line.split(' ', 2);
                return [tag.slice(TAG_PREFIX.length), date] as const;
            }),
    );
}

/**
The changelog collection: one entry per release of CHANGELOG.md, with its title, date, summary, and rendered notes.
*/
export const changelogLoader: Loader = {
    name: CHANGELOG_LOADER_NAME,
    async load(context) {
        const folder = new URL('../', context.config.root);
        const releases = splitReleases(readFileSync(new URL('CHANGELOG.md', folder), 'utf8').replaceAll('\r\n', '\n'));
        const dates = await readReleaseDates(fileURLToPath(folder));
        context.store.clear();
        await Promise.all(
            releases.map(async ({ version, title, summary, notes }) => {
                const data = await context.parseData({
                    id: version,
                    data: { version, title, summary, date: dates.get(version) },
                });
                context.store.set({
                    id: version,
                    data,
                    body: notes,
                    rendered: await context.renderMarkdown(notes).then((content) => ({
                        ...content,
                        html: setNotesBreaks(content.html),
                    })),
                    digest: context.generateDigest({ data, notes }),
                });
            }),
        );
    },
};
