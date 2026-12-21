import { listSqlTokens } from '#cli/parsers/code/sql.ts';
import { replaceRanges } from '#cli/system/text/positions.ts';
import { ARRAY_RETURN, ARRAY_DECLARATION } from '#cli/config/parsers/code.ts';

/**
Without a database the PL/pgSQL parser treats a named composite array as a record. A built-in scalar array
lets it parse RETURN and INTO. Only replace the type name so the query text and its positions stay intact.
*/
function replaceArrayTypes(text: string, pattern: RegExp): string {
    const tokens = listSqlTokens(text).toArray();
    const masked = replaceRanges(text, ' '.repeat(text.length), tokens);
    const characters = text.split('');
    for (const match of masked.matchAll(pattern)) {
        const [, type = ''] = match;
        const start = match.index + match[0].lastIndexOf(type);
        characters.splice(start, type.length, ...'int'.padEnd(type.length));
    }
    return characters.join('');
}

export function buildArraySource(text: string): string {
    const header = replaceArrayTypes(text, ARRAY_RETURN);
    let copy = header;
    for (const { kind, start, end } of listSqlTokens(header)) {
        if (kind !== 'dollar') continue;
        const tag = header.indexOf('$', start + 1) - start + 1;
        const code = header.slice(start + tag, end - tag);
        const replaced = replaceArrayTypes(code, ARRAY_DECLARATION);
        copy = copy.slice(0, start + tag) + replaced + copy.slice(end - tag);
    }
    return copy;
}
