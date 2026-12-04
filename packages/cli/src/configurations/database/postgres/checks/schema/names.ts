import type { Node, RangeVar, RoleSpec, Constraint } from '@pgsql/types';
import { findNodeFields, listNodeFields } from '#cli/parsers/code/sql.ts';

import {
    KEYWORD_ROLES,
    PUBLIC_SCHEMA,
    MAX_NAME_BYTES,
    SCHEMA_NAME_INDEX,
    CONSTRAINT_SUFFIXES,
} from '#cli/config/configurations/postgres/schema.ts';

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
export function buildDefaultName(table: string, columns: string[], label: string): string {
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

// A name list ends with the name, after the schema and the database when it names them.
export function qualifyNameList(names: Node[] | undefined): string {
    const path = listNodeFields(names, 'String').map(({ sval = '' }) => sval);
    return qualifyName(path.at(SCHEMA_NAME_INDEX), path.at(-1));
}

export function qualifyRelation(relation: RangeVar | undefined): string {
    return qualifyName(relation?.schemaname, relation?.relname);
}

// A column reference ends with the column, after any table, schema, and database that it names.
export function getColumnName(expression: Node | undefined): string | undefined {
    return listNodeFields(findNodeFields(expression, 'ColumnRef')?.fields, 'String').at(-1)?.sval;
}

export function getRoleName({ roletype, rolename }: RoleSpec): string {
    return rolename ?? KEYWORD_ROLES[roletype ?? ''] ?? '';
}

// The replay keeps no name with a dot in it, so the first dot of a key ends its schema.
export function splitName(key: string): [string, string] {
    const dot = key.indexOf('.');
    return [key.slice(0, dot), key.slice(dot + 1)];
}

export function buildConstraintName(table: string, node: Constraint, keys: string[]): string {
    const constraintName = node.conname ?? '';
    if (constraintName !== '') return constraintName;
    // Postgres adds a digit to a column name that the INCLUDE columns repeat, so `UNIQUE (p_id) INCLUDE (p_id)` gives
    // `rep_p_id_p_id1_key` where the replay gives `rep_p_id_p_id_key`.
    const included = listNodeFields(node.including, 'String').map(({ sval = '' }) => sval);
    const columns = node.contype === 'CONSTR_PRIMARY' ? [] : [...keys, ...included];
    return buildDefaultName(splitName(table)[1], columns, CONSTRAINT_SUFFIXES[node.contype ?? ''] ?? '');
}
