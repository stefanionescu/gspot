import type { Constraint } from '@pgsql/types';
import { PUBLIC_SCHEMA, MAX_NAME_BYTES, CONSTRAINT_SUFFIXES } from '#cli/config/configurations/postgres/schema.ts';

function clipName(name: string, bytes: number): string {
    let clipped = '';
    for (const character of name) {
        if (Buffer.byteLength(clipped + character) > bytes) break;
        clipped += character;
    }
    return clipped;
}

/**
Build the name that Postgres gives a key or an index that a statement leaves unnamed: the table, the columns, and the
label, joined by `_`. A name longer than Postgres allows loses bytes from the longer of the table and the columns first,
and the cut never splits a character.
*/
function buildDefaultName(table: string, columns: string[], label: string): string {
    const joinedColumns = columns.length === 0 ? [] : [columns.join('_')];
    // The label and the joined columns each follow a `_`.
    const available = MAX_NAME_BYTES - Buffer.byteLength(label) - joinedColumns.length - 1;
    let tableBytes = Buffer.byteLength(table);
    let columnBytes = Buffer.byteLength(joinedColumns.join(''));
    while (tableBytes + columnBytes > available) {
        if (tableBytes > columnBytes) tableBytes -= 1;
        else columnBytes -= 1;
    }
    const clippedColumns = joinedColumns.map((joined) => clipName(joined, columnBytes));
    return [clipName(table, tableBytes), ...clippedColumns, label].join('_');
}

export function qualifyName(schema: string | undefined, name: string | undefined = ''): string {
    return `${schema === undefined || schema === '' ? PUBLIC_SCHEMA : schema}.${name}`;
}

export function buildConstraintName(table: string, node: Constraint, keys: string[]): string {
    const constraintName = node.conname ?? '';
    if (constraintName !== '') return constraintName;
    const columns = node.contype === 'CONSTR_PRIMARY' ? [] : keys;
    return buildDefaultName(
        table.slice(table.indexOf('.') + 1),
        columns,
        CONSTRAINT_SUFFIXES[node.contype ?? ''] ?? '',
    );
}
