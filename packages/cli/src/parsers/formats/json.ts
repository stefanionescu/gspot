import type { z } from 'zod';
import { isDeepStrictEqual } from 'node:util';
import { GspotError } from '#cli/system/errors.ts';
import { compareText } from '#cli/system/text/order.ts';
import type { TextPosition } from '#cli/types/system.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import { parseFileFields } from '#cli/parsers/validation.ts';
import type { KeyPath, EditableFile } from '#cli/types/parsers.ts';
import { findValueAt, normalizeTables } from '#cli/system/tables.ts';
import { JSONC_OPTIONS, DEFAULT_JSON_INDENT, JSON_INDENT_PATTERN } from '#cli/config/parsers/formats.ts';

import {
    parse,
    modify,
    parseTree,
    applyEdits,
    type ParseError,
    findNodeAtLocation,
    printParseErrorCode,
} from 'jsonc-parser/lib/esm/main.js';

function findInsertionIndex(properties: string[], name: string): number {
    const isSorted = properties.every(
        (property, index) => index === 0 || compareText(properties[index - 1] as string, property) <= 0,
    );
    return isSorted ? properties.filter((property) => compareText(property, name) < 0).length : properties.length;
}

export function parseJsonFile(path: string, text: string): Record<string, unknown>;

export function parseJsonFile<Value>(path: string, text: string, schema: z.ZodType<Value>): Value;

export function parseJsonFile(path: string, text: string, schema?: z.ZodType): unknown {
    const errors: ParseError[] = [];
    const offset = text.startsWith('\u{FEFF}') ? 1 : 0;
    const value: unknown = parse(text.slice(offset), errors, JSONC_OPTIONS);
    const error = errors[0];
    if (error !== undefined) {
        const position = getPosition(text, error.offset + offset);
        throw new GspotError(
            'parse',
            `${path}:${String(position.line)}:${String(position.column)} is not valid JSON: ${printParseErrorCode(error.error)}. Fix the file.`,
            position,
        );
    }
    if (typeof value !== 'object' || value === null || Array.isArray(value) || value instanceof Date)
        throw new GspotError('parse', `${path} must contain a JSON object. Fix the file.`);
    return schema === undefined ? value : parseFileFields(path, value, schema);
}

/**
Parse a JSON text into its syntax tree, to find where its keys sit.

@returns a function that gives the line and column of the property at a key path, or of the start of the text when
the path is not in the tree.
*/
export function parseJsonPositions(text: string): (keys: KeyPath) => TextPosition {
    const tree = parseTree(text);
    return (keys) =>
        getPosition(text, tree === undefined ? 0 : (findNodeAtLocation(tree, [...keys])?.parent?.offset ?? 0));
}

/**
Open a JSON text for edits that keep its form. An edit that sets a value takes the indent of the text and puts each new
key on its own line. A new key goes in order among the keys of its object when they are sorted, and last when they are
not. An object that an edit creates goes last in its parent. A removal is not formatted, because the formatter rewrites
the whole lines around it and spreads a one-line array or object there.
*/
export function openJsonFile(path: string, text: string): EditableFile {
    const indent = JSON_INDENT_PATTERN.exec(text)?.[0] ?? DEFAULT_JSON_INDENT;
    const formattingOptions = { insertSpaces: !indent.startsWith('\t'), tabSize: indent.length };
    let editedText = text;
    let document = parseJsonFile(path, editedText);
    return {
        getValue: (keys) => normalizeTables(findValueAt(document, keys)),
        set(keys, value) {
            if (isDeepStrictEqual(normalizeTables(findValueAt(document, keys)), normalizeTables(value))) return;
            const offset = editedText.startsWith('\u{FEFF}') ? 1 : 0;
            const source = editedText.slice(offset);
            const name = keys.at(-1);
            const parent = findValueAt(document, keys.slice(0, -1));
            const hasParent = typeof parent === 'object' && parent !== null && !Array.isArray(parent);
            const edits = modify(source, [...keys], value, {
                ...(value !== undefined && { formattingOptions }),
                ...(hasParent &&
                    typeof name === 'string' && {
                        getInsertionIndex: (properties: string[]) => findInsertionIndex(properties, name),
                    }),
            });
            const next = editedText.slice(0, offset) + applyEdits(source, edits);
            document = parseJsonFile(path, next);
            editedText = next;
        },
        getText: () => editedText,
    };
}
