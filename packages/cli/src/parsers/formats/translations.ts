import type { TranslationMessage } from '#cli/types/parsers/formats.ts';
import { parseJsonFile, parseJsonPositions } from '#cli/parsers/formats/json.ts';

function flattenMessages(value: unknown, prefix = ''): Map<string, string> {
    if (value === null || typeof value !== 'object') return new Map();
    const pairs = Object.entries(value).flatMap(([key, child]): Array<[string, string]> => {
        const name = prefix === '' ? key : `${prefix}.${key}`;
        return typeof child === 'string' ? [[name, child]] : flattenMessages(child, name).entries().toArray();
    });
    return new Map(pairs);
}

/**
Parse the messages of a JSON translation file: each string at any depth, under the dotted path of its keys, with the
line of its key.
*/
export function parseTranslationFile(path: string, text: string): Map<string, TranslationMessage> {
    const messages = flattenMessages(parseJsonFile(path, text));
    const findPosition = parseJsonPositions(text);
    return new Map(
        messages
            .entries()
            .map(([key, message]): [string, TranslationMessage] => [
                key,
                { text: message, line: findPosition(key.split('.')).line },
            ]),
    );
}
