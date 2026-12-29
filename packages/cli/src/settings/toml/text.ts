import { isDeepStrictEqual } from 'node:util';
import { remember } from '#cli/system/cache.ts';
import { stringify } from '@decimalturn/toml-patch';
import type { RunCache } from '#cli/types/system.ts';
import { selectFormat } from '#cli/settings/tables.ts';
import { compareText } from '#cli/system/text/order.ts';
import { readTrackedText } from '#cli/system/files/reads.ts';
import { settingsSchema } from '#cli/schemas/settings/file.ts';
import { SETTINGS_FILE } from '#cli/config/repository/files.ts';
import { parseTomlFile } from '#cli/parsers/formats/toml/parse.ts';
import { buildPatchedToml } from '#cli/parsers/formats/toml/edit.ts';
import { findValueAt, normalizeTables } from '#cli/system/tables.ts';
import type { TomlTable, TaploLayout } from '#cli/types/settings.ts';
import { TOML_KINDS, SETTINGS_TOML_FORMAT } from '#cli/config/parsers/formats.ts';
import type { KeyPath, TomlBlock, TomlValue, TomlSyntax } from '#cli/types/parsers/formats.ts';
import { ROOT_KEYS, TOML_FILES, LAST_TABLES, FIRST_TABLES } from '#cli/config/settings/file.ts';
import { getTomlRange, parseTomlSyntax, parseTomlDocument } from '#cli/parsers/formats/toml/syntax.ts';

const SETTINGS_SYNTAX = Symbol('settings syntax');

function sortTable(table: TomlTable): TomlTable {
    const placed = new Set<string>([...ROOT_KEYS, ...FIRST_TABLES, ...LAST_TABLES]);
    const order = [
        ...ROOT_KEYS,
        ...FIRST_TABLES,
        ...Object.keys(table)
            .filter((key) => !placed.has(key))
            .toSorted((left, right) => compareText(left, right)),
        ...LAST_TABLES,
    ];
    return Object.fromEntries(order.filter((key) => Object.hasOwn(table, key)).map((key) => [key, table[key]]));
}

function getTaploLayout(written: TomlTable): TaploLayout {
    const schema = settingsSchema.shape.format;
    const format = selectFormat(schema.safeParse(written['format']).data ?? schema.parse({}), TOML_FILES, '');
    return {
        width: format.print_width,
        indent: format.indent_style === 'tab' ? '\t' : ' '.repeat(format.indent_width),
    };
}

function findLineStart(text: string, blocks: TomlBlock[], block: TomlBlock): number {
    let index = blocks.indexOf(block);
    let previous = blocks[index - 1];
    while (
        previous !== undefined &&
        'raw' in previous &&
        previous.loc.end.line === (blocks[index] as TomlBlock).loc.start.line - 1
    ) {
        index -= 1;
        previous = blocks[index - 1];
    }
    const start = getTomlRange(blocks[index] as TomlBlock)[0];
    return text.lastIndexOf('\n', start - 1) + 1;
}

function addSection(
    text: string,
    written: string,
    place: { blocks: TomlBlock[]; next: TomlBlock | undefined },
): string {
    if (place.next === undefined) return text.trim() === '' ? `${written}\n` : `${text.trimEnd()}\n\n${written}\n`;
    const position = findLineStart(text, place.blocks, place.next);
    const before = text.slice(0, position);
    const separator = position === 0 || before.endsWith('\n\n') ? '' : '\n';
    return `${before}${separator}${written}\n\n${text.slice(position)}`;
}

function addAfterLine(text: string, written: string, block: TomlBlock): string {
    const lineEnd = text.indexOf('\n', getTomlRange(block)[1]);
    const position = lineEnd === -1 ? text.length : lineEnd + 1;
    const head = text.slice(0, position);
    return `${head}${head.endsWith('\n') ? '' : '\n'}${written}\n${text.slice(position)}`;
}

function addRootKey(
    text: string,
    written: string,
    place: { blocks: TomlBlock[]; next: TomlBlock | undefined; last: TomlBlock | undefined },
): string {
    const { blocks, next, last } = place;
    if (last !== undefined && (next === undefined || !('value' in next))) return addAfterLine(text, written, last);
    if (next === undefined) return text.trim() === '' ? `${written}\n` : `${text.trimEnd()}\n\n${written}\n`;
    const position = findLineStart(text, blocks, next);
    const gap = 'value' in next ? '\n' : '\n\n';
    return `${text.slice(0, position)}${written}${gap}${text.slice(position)}`;
}

function addTopLevelSetting(text: string, setting: { key: string; value: unknown }, order: readonly string[]): string {
    const written = stringify({ [setting.key]: setting.value }, SETTINGS_TOML_FORMAT).trimEnd();
    const blocks = parseTomlDocument(text).cst;
    const rank = order.indexOf(setting.key);
    const ranked = blocks.flatMap((block) => {
        if ('raw' in block) return [];
        const keys = 'value' in block ? block.key.value : block.key.item.value;
        return [{ block, isKey: 'value' in block, rank: order.indexOf(String(keys[0])) }];
    });
    if (!('value' in (parseTomlDocument(written).cst[0] as TomlBlock)))
        return addSection(text, written, {
            blocks,
            next: ranked.find((each) => !each.isKey && each.rank > rank)?.block,
        });
    const next = ranked.find((each) => !each.isKey || each.rank > rank);
    const last = ranked.findLast(
        (each) => each.isKey && (next === undefined || each.block.loc.start.line < next.block.loc.start.line),
    );
    return addRootKey(text, written, { blocks, next: next?.block, last: last?.block });
}

function formatTaploValue(node: TomlValue, text: string): string {
    if (!('items' in node)) {
        const [start, end] = getTomlRange(node);
        return text.slice(start, end);
    }
    // Each entry of an inline table is a pair with a key, and each entry of an inline array is a value.
    const formatted = node.items.map(({ item: entry }) =>
        'key' in entry
            ? `${entry.key.raw} = ${formatTaploValue(entry.value, text)}`
            : formatTaploValue(entry as TomlValue, text),
    );
    if (TOML_KINDS.get(node.type) === 'inline-array') return `[${formatted.join(', ')}]`;
    return formatted.length === 0 ? '{}' : `{ ${formatted.join(', ')} }`;
}

function formatTaploRow(text: string, value: TomlValue, layout: TaploLayout): string {
    const [start] = getTomlRange(value);
    const lineStart = text.lastIndexOf('\n', start - 1) + 1;
    const inline = formatTaploValue(value, text);
    if (
        !('items' in value) ||
        TOML_KINDS.get(value.type) !== 'inline-array' ||
        value.items.length === 0 ||
        start - lineStart + inline.length <= layout.width
    )
        return inline;
    const margin = /^[\t ]*/u.exec(text.slice(lineStart))?.[0] ?? '';
    const lines = value.items.map(
        ({ item: element }) => `${margin}${layout.indent}${formatTaploValue(element as TomlValue, text)},`,
    );
    return `[\n${lines.join('\n')}\n${margin}]`;
}

function formatTaploValues(text: string, previous: Record<string, unknown>, layout: TaploLayout): string {
    const edited = parseTomlFile(SETTINGS_FILE, text);
    const syntax = parseTomlSyntax(text, edited);
    const rows = new Set(
        syntax.document.cst.flatMap((block) => {
            if ('value' in block) return [block];
            return 'raw' in block ? [] : block.items.filter((row) => 'value' in row);
        }),
    );
    const replacements = syntax.pathNodes.flatMap((pathNode) => {
        if (pathNode.kind !== 'key' || !rows.has(pathNode.node)) return [];
        const { value } = pathNode.node;
        const [start, end] = getTomlRange(value);
        const isList = 'items' in value;
        const isWritten = !isDeepStrictEqual(
            findValueAt(previous, pathNode.keyPath),
            findValueAt(edited, pathNode.keyPath),
        );
        return isList && isWritten && !text.slice(start, end).includes('\n')
            ? [{ start, end, text: formatTaploRow(text, value, layout) }]
            : [];
    });
    return replacements
        .toSorted((left, right) => right.start - left.start)
        .reduce(
            (written, { start, end, text: replacement }) => written.slice(0, start) + replacement + written.slice(end),
            text,
        );
}

export function buildSettingsText(template: string, written: TomlTable): string {
    const syntax = parseTomlSyntax(template, parseTomlFile(SETTINGS_FILE, template));
    if (isDeepStrictEqual(normalizeTables(written), normalizeTables(syntax.value))) return template;
    const sorted = sortTable(written);
    const order = Object.keys(sorted);
    const added = order.filter((key) => !Object.hasOwn(syntax.value, key));
    const kept = Object.fromEntries(Object.entries(sorted).filter(([key]) => !added.includes(key)));
    let text = buildPatchedToml(syntax, kept, SETTINGS_TOML_FORMAT);
    for (const key of added) text = addTopLevelSetting(text, { key, value: sorted[key] }, order);
    return formatTaploValues(text, syntax.value, getTaploLayout(written));
}

export function readSettingsSyntax(cache: RunCache, written: TomlTable): TomlSyntax {
    return remember(cache, SETTINGS_SYNTAX, written, () => {
        const text = readTrackedText(cache, SETTINGS_FILE);
        return parseTomlSyntax(text, written);
    });
}

/**
Find the line of a setting in gspot.toml. The deepest node whose path starts the keys wins, so a key inside a record
points at its own line, and a whole record at its header. A setting with no such node points at the first line inside
its keys, or else at line 1.
*/
export function findSettingLine(syntax: TomlSyntax, keyPath: KeyPath): number {
    const source = syntax.pathNodes
        .filter((node) => node.keyPath.every((key, index) => key === keyPath[index]))
        .toSorted((left, right) => right.keyPath.length - left.keyPath.length)[0];
    const [inside] = syntax.pathNodes
        .filter((node) => keyPath.every((key, index) => key === node.keyPath[index]))
        .map(({ node }) => node.loc.start.line)
        .toSorted((left, right) => left - right);
    return source?.node.loc.start.line ?? inside ?? 1;
}
