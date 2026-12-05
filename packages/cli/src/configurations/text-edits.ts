import type { LayoutEdit } from '#cli/types/configurations/shared.ts';

/**
Write the edits of a fix into a text, from the last edit up so that the offsets of the edits above stay true.
*/
export function applyLayoutEdits(text: string, edits: readonly LayoutEdit[]): string {
    let written = text;
    // An edit that replaces text goes before an insertion at the same offset, so that the insertion keeps its place.
    const lastFirst = edits.toSorted(
        (one, other) => other.range.start - one.range.start || other.range.end - one.range.end,
    );
    for (const { range, form } of lastFirst)
        written = `${written.slice(0, range.start)}${form}${written.slice(range.end)}`;
    return written;
}
