import type { HeaderBlock, NumberedLine, ParsedHeadersFile } from '#cli/types/parsers.ts';

import {
    DETACH_PREFIX,
    INDENTED_LINE,
    PATH_PREFIXES,
    HTTP_HEADER_LINE,
    BLOCK_PATH_MESSAGE,
    MALFORMED_HEADER_MESSAGE,
    HEADER_WITHOUT_PATH_MESSAGE,
} from '#cli/config/parsers/formats.ts';

function addHeader(block: HeaderBlock | undefined, line: NumberedLine): NumberedLine[] {
    if (block === undefined) return [{ number: line.number, text: HEADER_WITHOUT_PATH_MESSAGE }];
    const header = line.text.trim();
    if (header.startsWith(DETACH_PREFIX)) return [];
    if (!HTTP_HEADER_LINE.test(header)) return [{ number: line.number, text: MALFORMED_HEADER_MESSAGE }];
    const colon = header.indexOf(':');
    block.headers.push({ name: header.slice(0, colon).toLowerCase(), value: header.slice(colon + 1).trim() });
    return [];
}

/**
List the lines of a `_headers` or `_redirects` file that are neither blank nor a `#` comment, numbered from 1.
*/
export function splitContentLines(text: string): NumberedLine[] {
    return text
        .split('\n')
        .map((text, index) => ({ text, number: index + 1 }))
        .filter((line) => line.text.trim() !== '' && !line.text.trimStart().startsWith('#'));
}

/**
Parse a `_headers` file into its blocks. A line that breaks the format goes to `errors` with the message that says how
to fix it, and the parse goes on.
*/
export function parseHeadersFile(text: string): ParsedHeadersFile {
    const blocks: HeaderBlock[] = [];
    const errors: NumberedLine[] = [];
    for (const line of splitContentLines(text)) {
        if (!INDENTED_LINE.test(line.text)) {
            blocks.push({ path: line.text.trim(), headers: [] });
            if (PATH_PREFIXES.every((prefix) => !line.text.startsWith(prefix)))
                errors.push({
                    number: line.number,
                    text: BLOCK_PATH_MESSAGE,
                });
            continue;
        }
        errors.push(...addHeader(blocks.at(-1), line));
    }
    return { blocks, errors };
}
