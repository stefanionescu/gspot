import type { FileRow, TomlValue, FileExcerpt, SetupSettings } from '#docs/types/mocks.ts';

import {
    FILE_GAP,
    MOCK_WORD,
    TOML_LINE_WIDTH,
    TOML_ARRAY_INDENT,
    MARKDOWN_KEPT_LINE,
    MARKDOWN_UNWRAPPED,
    MARKDOWN_LIST_MARKER,
    MARKDOWN_BLOCK_START,
} from '#docs/config/frame.ts';

/**
Format a `key = value` line of TOML. An array that makes the line too long for a window moves its values to a line of
their own.
*/
function formatTomlLine(key: string, value: TomlValue): string {
    if (typeof value !== 'object')
        return `${key} = ${typeof value === 'string' ? JSON.stringify(value) : String(value)}`;
    const values = value.map((text) => JSON.stringify(text)).join(', ');
    const line = `${key} = [${values}]`;
    return line.length > TOML_LINE_WIDTH ? `${key} = [\n${TOML_ARRAY_INDENT}${values},\n]` : line;
}

/**
Join the line at `start` with the lines that continue its paragraph or list item, up to a blank line or a new block.
*/
function joinBlockLines(lines: readonly string[], start: number): { text: string; end: number } {
    let text = lines[start] ?? '';
    let end = start;
    let next = lines[end + 1];
    while (next !== undefined && next.trim() !== '' && !MARKDOWN_BLOCK_START.test(next)) {
        text += ` ${next.trim()}`;
        end += 1;
        next = lines[end + 1];
    }
    return { text, end };
}

/**
Find where an excerpt of rewrapped Markdown ends: after at most `lines` lines, at the end of a paragraph or a list item.
The line after the excerpt opens a new block when it is blank, or when it starts a heading, a comment, or a list item.
*/
function findBlockEnd(viewLines: readonly string[], lines: number): number {
    for (let end = Math.min(lines, viewLines.length); end > 0; end -= 1) {
        const next = viewLines[end];
        if (next === undefined || next.trim() === '' || MARKDOWN_BLOCK_START.test(next)) return end;
    }
    throw new Error(`The first block of a Markdown excerpt runs past ${String(lines)} lines.`);
}

/**
Break text into lines of at most `width` characters at its spaces. A word longer than the width keeps a line of its own.
*/
export function wrapWords(text: string, width: number): string[] {
    const lines: string[] = [];
    let line = '';
    for (const [word] of text.matchAll(MOCK_WORD)) {
        if (line !== '' && line.length + 1 + word.length > width) {
            lines.push(line);
            line = word;
        } else line = line === '' ? word : `${line} ${word}`;
    }
    return line === '' ? lines : [...lines, line];
}

/**
Break the paragraphs and list items of Markdown into lines of at most `width` characters, so a file view of it fits its
window. Markdown joins the lines of a paragraph, so the text keeps its meaning. A list item hangs under its marker.
*/
export function wrapMarkdown(text: string, width: number): string {
    const source = text.replaceAll('\r\n', '\n').split('\n');
    const lines: string[] = [];
    let index = 0;
    while (index < source.length) {
        const line = source[index] ?? '';
        if (line.trim() === '' || MARKDOWN_KEPT_LINE.test(line)) {
            lines.push(line);
            index += 1;
            continue;
        }
        const block = joinBlockLines(source, index);
        const [marker = ''] = MARKDOWN_LIST_MARKER.exec(block.text) ?? [];
        const segments = wrapWords(block.text.slice(marker.length), width - marker.length);
        lines.push(
            ...segments.map((segment, position) => `${position === 0 ? marker : ' '.repeat(marker.length)}${segment}`),
        );
        index = block.end + 1;
    }
    return lines.join('\n');
}

/**
Format the `gspot.toml` of a stack: its configurations, then each table of settings.
*/
export function formatSettingsFile({ configurations, tables = {}, level }: SetupSettings): string {
    const sections = Object.entries(tables).map(([table, settings]) =>
        [`[${table}]`, ...Object.entries(settings).map(([key, value]) => formatTomlLine(key, value))].join('\n'),
    );
    const lines = [formatTomlLine('configurations', configurations)];
    if (level !== undefined) lines.push(formatTomlLine('level', level));
    return [lines.join('\n'), ...sections].join('\n\n');
}

/**
Show the first lines of a file, at most `lines` rows. A line longer than `width` runs past the window, so each run of
such lines gives way to one gap. A file that goes on past the last row ends with a gap. Each line keeps its number.
*/
export function excerptFile(text: string, { lines, width }: { lines: number; width: number }): FileExcerpt {
    const rows = text
        .trimEnd()
        .split('\n')
        .map((line, index): FileRow => (line.length <= width ? { text: line, number: index + 1 } : { text: FILE_GAP }))
        .filter((row, index, all) => row.number !== undefined || all[index - 1]?.number !== undefined);
    const shown = rows.slice(0, lines);
    const excerpt = rows.length > lines && shown.at(-1)?.number !== undefined ? [...shown, { text: FILE_GAP }] : shown;
    return { code: excerpt.map((row) => row.text).join('\n'), numbers: excerpt.map((row) => row.number) };
}

/**
Show the first blocks of a Markdown file, rewrapped to `width` characters, in at most `lines` lines. The view ends at
the end of a paragraph or a list item, and before the first table or code block. A file that goes on past the view
ends with a gap.
*/
export function excerptMarkdown(text: string, { lines, width }: { lines: number; width: number }): FileExcerpt {
    const source = text.replaceAll('\r\n', '\n').trimEnd().split('\n');
    const stop = source.findIndex((line) => MARKDOWN_UNWRAPPED.test(line));
    const head = (stop === -1 ? source : source.slice(0, stop)).join('\n').trimEnd();
    const viewLines = wrapMarkdown(head, width).split('\n');
    const end = findBlockEnd(viewLines, lines);
    const rows = viewLines
        .slice(0, end)
        .join('\n')
        .trimEnd()
        .split('\n')
        .map((line, index): FileRow => ({ text: line, number: index + 1 }));
    const excerpt = end < viewLines.length || stop !== -1 ? [...rows, { text: FILE_GAP }] : rows;
    return { code: excerpt.map((row) => row.text).join('\n'), numbers: excerpt.map((row) => row.number) };
}
