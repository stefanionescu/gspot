import type { Constraint } from '@pgsql/types';
import type { Location, ForeignKey, SchemaState } from '#cli/types/configurations/database.ts';
import { qualifyName, buildConstraintName } from '#cli/configurations/database/postgres/checks/schema/names.ts';

export function addForeignKey(state: SchemaState, location: Location, node: Constraint, columns: string[]): void {
    const constraints = state.constraints.get(location.table) ?? new Map<string, ForeignKey>();
    constraints.set(buildConstraintName(location.table, node, columns), {
        table: location.table,
        columns,
        referencedTable: qualifyName(node.pktable?.schemaname, node.pktable?.relname),
        path: location.migration.path,
        offset: location.statement.start,
        text: location.migration.text,
    });
    state.constraints.set(location.table, constraints);
}

export function dropForeignKeys(state: SchemaState, isDropped: (key: ForeignKey) => boolean): void {
    for (const constraints of state.constraints.values())
        for (const [name, key] of constraints) if (isDropped(key)) constraints.delete(name);
}
