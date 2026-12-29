import type { Node, Constraint, AlterTableCmd } from '@pgsql/types';
import { listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import { KEY_CONSTRAINT_KINDS } from '#cli/config/configurations/postgres/schema.ts';
import { buildConstraintName } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import { addForeignKey } from '#cli/configurations/database/postgres/checks/schema/foreign-keys.ts';
import { moveEntry, recordRename } from '#cli/configurations/database/postgres/checks/schema/state.ts';
import type { Location, SchemaState, WrittenConstraint } from '#cli/types/configurations/postgres/schema.ts';

/**
List the constraints that table elements or the definitions of ALTER TABLE commands write: the constraints of each
column with the name of the column, then the table constraints.
*/
export function listConstraints(nodes: Node[] | undefined): WrittenConstraint[] {
    const inColumns = listNodeFields(nodes, 'ColumnDef').flatMap((column) =>
        listNodeFields(column.constraints, 'Constraint').map((node) => ({ node, column: column.colname ?? '' })),
    );
    const inTable = listNodeFields(nodes, 'Constraint').map((node) => ({ node }));
    return [...inColumns, ...inTable];
}

export function rememberConstraint(state: SchemaState, table: string, name: string, kind: string): void {
    const names = state.constraints.get(table) ?? new Map<string, string>();
    names.set(name, kind);
    state.constraints.set(table, names);
}

export function listKeyColumns(node: Constraint, column?: string): string[] {
    const fields = node.contype === 'CONSTR_FOREIGN' ? node.fk_attrs : node.keys;
    return column === undefined ? listNodeFields(fields, 'String').map(({ sval = '' }) => sval) : [column];
}

export function addConstraint(state: SchemaState, location: Location, node: Constraint, column?: string): void {
    const kind = node.contype ?? '';
    if (!KEY_CONSTRAINT_KINDS.has(kind)) {
        if (node.conname !== undefined) rememberConstraint(state, location.table, node.conname, kind);
        return;
    }
    const columns = listKeyColumns(node, column);
    const name = buildConstraintName(location.table, node, columns);
    rememberConstraint(state, location.table, name, kind);
    if (kind === 'CONSTR_FOREIGN') addForeignKey(state, location, node, columns);
    else if (columns.length > 0) {
        state.indexes.push({
            table: location.table,
            name,
            columns,
            unique: true,
            constraint: name,
            schema: location.table.slice(0, location.table.indexOf('.')),
        });
    }
}

export function dropConstraint(state: SchemaState, at: Location, command: AlterTableCmd): void {
    const name = command.name ?? '';
    state.constraints.get(at.table)?.delete(name);
    state.foreignKeys.get(at.table)?.delete(name);
    state.indexes = state.indexes.filter((index) => !(index.table === at.table && index.constraint === name));
}

export function renameConstraint(state: SchemaState, source: Location, previous: string, name: string): void {
    const { table } = source;
    const names = state.constraints.get(table);
    const type = names?.get(previous);
    if (type !== undefined) recordRename(state, source, { kind: 'constraint', table, name, type });
    moveEntry(names, previous, name);
    moveEntry(state.foreignKeys.get(table), previous, name);
    for (const index of state.indexes) {
        if (index.table !== table || index.constraint !== previous) continue;
        index.constraint = name;
        index.name = name;
    }
}
