import { listSqlTokens } from '#cli/parsers/code/sql.ts';
import type { SqlStatement } from '#cli/types/parsers.ts';
import { getPosition } from '#cli/system/text/positions.ts';

import type {
    Migration,
    MigrationBanner,
    MigrationLayout,
    MigrationSection,
} from '#cli/types/configurations/database.ts';
import {
    COMMENT_PREFIX,
    LINE_BREAK_GAP,
    FILE_HEADER_TITLES,
    MIGRATION_SECTIONS,
    SECTION_BANNER_LINE,
    SECTION_BANNER_PATTERN,
    SECTION_TOPIC_SEPARATOR,
} from '#cli/config/configurations/postgres/sections.ts';

type CommentLine = { start: number; end: number; text: string };

/**
List the line comments that sit between statements, in file order. A comment inside a statement, such as one between
the columns of a table, stays out.
*/
function listOuterComments(migration: Migration): CommentLine[] {
    const { statements, text } = migration;
    let next = 0;
    return listSqlTokens(text)
        .filter((token) => {
            if (token.kind !== 'line-comment') return false;
            while ((statements[next]?.end ?? Infinity) < token.start) next += 1;
            return (statements[next]?.start ?? Infinity) > token.start;
        })
        .map((token) => ({ start: token.start, end: token.end, text: text.slice(token.start, token.end).trimEnd() }))
        .toArray();
}

function groupCommentLines(text: string, lines: readonly CommentLine[]): CommentLine[][] {
    const groups: CommentLine[][] = [];
    for (const [index, line] of lines.entries()) {
        const previous = lines[index - 1];
        const group = groups.at(-1);
        if (previous !== undefined && group !== undefined && LINE_BREAK_GAP.test(text.slice(previous.end, line.start)))
            group.push(line);
        else groups.push([line]);
    }
    return groups;
}

/**
Read the banners of one block of comment lines: the lines between each two lines of `=` signs. Two banners may share
the line between them, as a file header of a title and a purpose does.
*/
function readGroupBanners(text: string, group: readonly CommentLine[], firstStatement: number): MigrationBanner[] {
    const rules = group.flatMap((line, index) => (SECTION_BANNER_PATTERN.test(line.text) ? [index] : []));
    return rules.slice(1).flatMap((close, index) => {
        const open = rules[index] ?? close;
        const opening = group[open];
        const closing = group[close];
        const first = group[open + 1];
        if (close <= open + 1 || opening === undefined || closing === undefined || first === undefined) return [];
        const titles = group.slice(open + 1, close).map((line) => line.text.replace(COMMENT_PREFIX, ''));
        const isHeader = FILE_HEADER_TITLES.some((title) => titles[0]?.startsWith(title) === true);
        return [
            {
                start: opening.start,
                line: getPosition(text, first.start).line,
                titles,
                valid: opening.text === SECTION_BANNER_LINE && closing.text === SECTION_BANNER_LINE,
                header: isHeader && opening.start < firstStatement,
            },
        ];
    });
}

function readSection(banner: MigrationBanner): MigrationSection | undefined {
    const [title] = banner.titles;
    if (banner.header || banner.titles.length !== 1 || title === undefined) return undefined;
    const split = title.indexOf(SECTION_TOPIC_SEPARATOR);
    const name = split === -1 ? title : title.slice(0, split);
    const topic = split === -1 ? undefined : title.slice(split + SECTION_TOPIC_SEPARATOR.length);
    const section = MIGRATION_SECTIONS.find((other) => other === name);
    if (section === undefined || topic === '') return undefined;
    return { name: section, topic, banner, statements: [] };
}

/**
Read the banners of a migration and the statements under each section banner. A statement belongs to the last banner
above it.
*/
export function readMigrationLayout(migration: Migration): MigrationLayout {
    const firstStatement = migration.statements[0]?.start ?? migration.text.length;
    const banners = groupCommentLines(migration.text, listOuterComments(migration)).flatMap((group) =>
        readGroupBanners(migration.text, group, firstStatement),
    );
    const owners = new Map(banners.map((banner) => [banner, readSection(banner)]));
    const preamble: SqlStatement[] = [];
    for (const statement of migration.statements) {
        const banner = banners.findLast((other) => other.start < statement.start);
        if (banner === undefined || banner.header) preamble.push(statement);
        else owners.get(banner)?.statements.push(statement);
    }
    const sections = owners
        .values()
        .filter((section): section is MigrationSection => section !== undefined)
        .toArray();
    return { banners, sections, preamble };
}
