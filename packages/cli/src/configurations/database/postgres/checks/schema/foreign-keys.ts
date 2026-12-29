import type { Constraint } from '@pgsql/types';
import type { Location, ForeignKey, SchemaState } from '#cli/types/configurations/postgres/schema.ts';
import { qualifyRelation, buildConstraintName } from '#cli/configurations/database/postgres/checks/schema/names.ts';

export function addForeignKey(state: SchemaState, location: Location, node: Constraint, columns: string[]): void {
    const keys = state.foreignKeys.get(location.table) ?? new Map<string, ForeignKey>();
    keys.set(buildConstraintName(location.table, node, columns), {
        table: location.table,
        columns,
        referencedTable: qualifyRelation(node.pktable),
        migration: location.migration,
        statement: location.statement,
    });
    state.foreignKeys.set(location.table, keys);
}

export function dropForeignKeys(state: SchemaState, isDropped: (key: ForeignKey) => boolean): void {
    for (const keys of state.foreignKeys.values())
        for (const [name, key] of keys) if (isDropped(key)) keys.delete(name);
}
