import { COMMAND_JSON_FIELDS } from '#docs/config/reference.ts';
import type { JsonField, JsonTable } from '#docs/types/reference.ts';
import { CLI_REFERENCE, formatNameList } from '@gspothq/cli/reference';

type SectionLinks = Readonly<Record<string, string>>;

function getSectionAnchor(field: JsonField, links: SectionLinks): string | undefined {
    return field.fields.length === 0 ? undefined : links[field.name];
}

function listParentFields(fields: readonly JsonField[], links: SectionLinks): JsonField[] {
    return fields.flatMap((field) =>
        field.fields.length === 0 || getSectionAnchor(field, links) !== undefined
            ? []
            : [field, ...listParentFields(field.fields, links)],
    );
}

function buildJsonRows(command: string, fields: readonly JsonField[], links: SectionLinks): JsonTable['rows'] {
    return fields.map((field) => {
        if (field.description === undefined)
            throw new Error(`The JSON output of ${command} has no description of ${field.name}.`);
        const anchor = getSectionAnchor(field, links);
        return {
            name: field.name,
            description: field.description,
            href: anchor === undefined ? undefined : `#${anchor}`,
        };
    });
}

/**
Build the tables of the JSON output of a command: one of the fields of its object, then one of the fields of each
object or list of objects that a field holds. The first table leaves out the fields that every command object has, which
the page lists once. Fields that hold the same fields share a table. `links` maps the name of a field that holds fields
to the anchor of the section that lists them, and that field gets no table of its own.
*/
export function buildJsonTables(command: string, links: SectionLinks = {}): JsonTable[] {
    const fields = CLI_REFERENCE.jsonFields[command];
    if (fields === undefined) throw new Error(`The CLI has no JSON output named ${command}.`);
    const tables = new Map<string, { names: string[]; fields: readonly JsonField[] }>();
    for (const field of listParentFields(fields, links)) {
        const key = JSON.stringify(field.fields);
        const name = `\`${field.name}\``;
        const table = tables.get(key);
        if (table === undefined) tables.set(key, { names: [name], fields: field.fields });
        else table.names.push(name);
    }
    const listedFields = fields.filter(({ name }) => !COMMAND_JSON_FIELDS.has(name));
    return [
        { label: 'Field', rows: buildJsonRows(command, listedFields, links) },
        ...tables.values().map((table) => ({
            label: `Field of ${formatNameList(table.names, 'disjunction')}`,
            rows: buildJsonRows(command, table.fields, links),
        })),
    ];
}
