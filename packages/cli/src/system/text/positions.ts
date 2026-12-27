import { LINE_TEXT } from '#cli/config/system.ts';
import type { TextEdit, TextRange, TextPosition } from '#cli/types/system.ts';

export function listLineStarts(text: string, start = 0, end = text.length): number[] {
    const starts = [start];
    for (let at = text.indexOf('\n', start); at !== -1 && at < end; at = text.indexOf('\n', at + 1))
        starts.push(at + 1);
    return starts;
}

export function getLineIndent(text: string, offset = text.length): string {
    const start = text.lastIndexOf('\n', offset - 1) + 1;
    const prefix = text.slice(start, offset);
    return prefix.slice(0, prefix.length - prefix.trimStart().length);
}

export function getPosition(text: string, offset: number): TextPosition {
    const before = text.slice(0, offset);
    const line = before.split('\n').length;
    return { line, column: offset - before.lastIndexOf('\n') };
}

export function replaceRanges(base: string, overlay: string, ranges: readonly TextRange[]): string {
    const pieces: string[] = [];
    let offset = 0;
    for (const { start, end } of ranges) {
        pieces.push(base.slice(offset, start), overlay.slice(start, end));
        offset = end;
    }
    pieces.push(base.slice(offset));
    return pieces.join('');
}

/**
Parsers need the same line breaks and UTF-16 offsets after hiding comments or code.
*/
export function blankText(text: string, ranges?: readonly TextRange[]): string {
    if (ranges?.length === 0) return text;
    const blank = text.replaceAll(LINE_TEXT, (run) => ' '.repeat(run.length));
    return ranges === undefined ? blank : replaceRanges(text, blank, ranges);
}

/**
Write the edits of a fix into a text, from the last edit up so that the offsets of the edits above stay true.
*/
export function applyEdits(text: string, edits: readonly TextEdit[]): string {
    let written = text;
    // An edit that replaces text goes before an insertion at the same offset, so that the insertion keeps its place.
    const lastFirst = edits.toSorted(
        (one, other) => other.range.start - one.range.start || other.range.end - one.range.end,
    );
    for (const { range, form } of lastFirst)
        written = `${written.slice(0, range.start)}${form}${written.slice(range.end)}`;
    return written;
}
