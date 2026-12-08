import type { TomlValue, SetupSettings } from '#docs/types/mocks.ts';
import { MOCK_WORD, MARKDOWN_KEPT_LINE, MARKDOWN_LIST_MARKER, MARKDOWN_BLOCK_START } from '#docs/config/frame.ts';

function formatTomlValue(value: TomlValue): string {
    if (typeof value === 'string') return JSON.stringify(value);
    if (typeof value === 'object') return `[${value.map((text) => JSON.stringify(text)).join(', ')}]`;
    return String(value);
}

/**
Join the line at `start` with the lines that continue its paragraph or list item, up to a blank line or a new block.
*/
function readBlock(lines: readonly string[], start: number): { text: string; end: number } {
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
        const block = readBlock(source, index);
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
export function formatSettingsFile({ configurations, tables = {} }: SetupSettings): string {
    const sections = Object.entries(tables).map(([table, settings]) =>
        [`[${table}]`, ...Object.entries(settings).map(([key, value]) => `${key} = ${formatTomlValue(value)}`)].join(
            '\n',
        ),
    );
    return [`configurations = ${formatTomlValue(configurations)}`, ...sections].join('\n\n');
}
