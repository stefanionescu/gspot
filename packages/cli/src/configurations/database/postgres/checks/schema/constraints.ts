import { listNodeFields } from '#cli/parsers/code/sql.ts';
import type { Constraint, AlterTableCmd } from '@pgsql/types';
import type { Location, SchemaState } from '#cli/types/configurations/postgres.ts';
import { CONSTRAINT_SUFFIXES } from '#cli/config/configurations/postgres/schema.ts';
import { moveEntry } from '#cli/configurations/database/postgres/checks/schema/state.ts';
import { buildConstraintName } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import { addForeignKey } from '#cli/configurations/database/postgres/checks/schema/foreign-keys.ts';

export function addConstraint(state: SchemaState, location: Location, node: Constraint, column?: string): void {
    const kind = node.contype ?? '';
    if (!Reflect.has(CONSTRAINT_SUFFIXES, kind)) return;
    const { keys, columns } =
        column === undefined
            ? {
                  keys: listNodeFields(node.keys, 'String').map((stringNode) => stringNode.sval ?? ''),
                  columns: listNodeFields(node.fk_attrs, 'String').map((stringNode) => stringNode.sval ?? ''),
              }
            : { keys: [column], columns: [column] };
    if (kind === 'CONSTR_FOREIGN') addForeignKey(state, location, node, columns);
    else if (keys.length > 0) {
        const name = buildConstraintName(location.table, node, keys);
        state.indexes.push({
            table: location.table,
            name,
            columns: keys,
            unique: true,
            constraint: name,
            schema: location.table.slice(0, location.table.indexOf('.')),
        });
    }
}

export function dropConstraint(state: SchemaState, at: Location, command: AlterTableCmd): void {
    const name = command.name ?? '';
    state.foreignKeys.get(at.table)?.delete(name);
    state.indexes = state.indexes.filter((index) => !(index.table === at.table && index.constraint === name));
}

export function renameConstraint(state: SchemaState, table: string, previous: string, name: string): void {
    moveEntry(state.foreignKeys.get(table), previous, name);
    for (const index of state.indexes) {
        if (index.table !== table || index.constraint !== previous) continue;
        index.constraint = name;
        index.name = name;
    }
}
