import type { TextRange } from '#cli/types/system.ts';

/**
List the top-level parentheses of a masked statement as pairs of offsets.
*/
export function listTopParentheses(masked: string): Array<[number, number]> {
    const pairs: Array<[number, number]> = [];
    let depth = 0;
    let open = 0;
    for (const [index, character] of masked.split('').entries()) {
        if (character === '(' && depth++ === 0) open = index;
        else if (character === ')' && --depth === 0) pairs.push([open, index]);
    }
    return pairs;
}

/**
Split a list at its top-level commas. The masked text finds the commas, and the source trims each entry, because a
string at the end of an entry, such as a default value, is blank in the masked text.
*/
export function splitEntries(source: string, masked: string, open: number, close: number): TextRange[] {
    const entries: TextRange[] = [];
    let depth = 0;
    let start = open + 1;
    for (let index = open + 1; index <= close; index += 1) {
        const character = masked[index];
        if (character === '(') depth += 1;
        else if (character === ')' && index < close) depth -= 1;
        else if ((character === ',' && depth === 0) || index === close) {
            const text = source.slice(start, index);
            const lead = text.length - text.trimStart().length;
            entries.push({ start: start + lead, end: start + text.trimEnd().length });
            start = index + 1;
        }
    }
    return entries;
}
