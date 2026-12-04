import { listNodeFields } from '#cli/parsers/code/sql.ts';
import type { Constraint, AlterTableCmd } from '@pgsql/types';
import type { Location, SchemaState } from '#cli/types/configurations/database.ts';
import { CONSTRAINT_SUFFIXES } from '#cli/config/configurations/postgres/schema.ts';
import { dropIndexes } from '#cli/configurations/database/postgres/checks/schema/indexes.ts';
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
        const name = buildConstraintName(state, location.table, node, keys);
        state.indexes.push({
            table: location.table,
            schema: location.table.slice(0, location.table.indexOf('.')),
            name,
            columns: keys,
            notNull: [],
            unique: true,
            constraint: name,
            primary: kind === 'CONSTR_PRIMARY',
            included: listNodeFields(node.including, 'String').map((stringNode) => stringNode.sval ?? ''),
        });
    }
}

export function dropConstraint(state: SchemaState, at: Location, command: AlterTableCmd): void {
    const name = command.name ?? '';
    state.constraints.get(at.table)?.delete(name);
    dropIndexes(state, (index) => index.table === at.table && index.constraint === name, {
        isCascading: command.behavior === 'DROP_CASCADE',
    });
}

export function renameConstraint(state: SchemaState, table: string, previous: string, name: string): void {
    const constraints = state.constraints.get(table);
    const constraint = constraints?.get(previous);
    if (constraint !== undefined) {
        constraints?.delete(previous);
        constraints?.set(name, constraint);
    }
    for (const index of state.indexes) {
        if (index.table !== table || index.constraint !== previous) continue;
        index.constraint = name;
        index.name = name;
    }
}
