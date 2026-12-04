import type { Node, AlterTableCmd } from '@pgsql/types';
import { findNodeFields, listNodeFields } from '#cli/parsers/code/sql.ts';
import { moveEntry } from '#cli/configurations/database/postgres/checks/schema/state.ts';
import { dropIndexes } from '#cli/configurations/database/postgres/checks/schema/indexes.ts';
import { addConstraint } from '#cli/configurations/database/postgres/checks/schema/constraints.ts';
import { dropForeignKeys } from '#cli/configurations/database/postgres/checks/schema/foreign-keys.ts';
import { splitName, qualifyRelation } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import { DISABLED_OPTION_VALUES, SECURITY_INVOKER_OPTION } from '#cli/config/configurations/postgres/schema.ts';

import type {
    Location,
    SchemaState,
    StatementApplier,
    MigrationStatement,
} from '#cli/types/configurations/database.ts';

/**
Drop the tables that a test selects, with what the replay keeps for them. A migration may index, secure, or add a key to
a table that no migration creates, so each part of the state drops the entries that the test selects.
*/
export function dropTables(state: SchemaState, isDropped: (table: string) => boolean): void {
    for (const entries of [state.tables, state.columns, state.policies, state.foreignKeys])
        for (const table of entries.keys()) if (isDropped(table)) entries.delete(table);
    for (const table of state.secured) if (isDropped(table)) state.secured.delete(table);
    dropIndexes(state, (index) => isDropped(index.table));
    // Postgres drops a table that a foreign key references only with CASCADE, which drops that foreign key.
    dropForeignKeys(state, (key) => isDropped(key.referencedTable));
}

export const applyCreateTable: StatementApplier<'CreateStmt'> = (statement, state, migration) => {
    const table = qualifyRelation(statement.fields.relation);
    if (state.tables.has(table) && statement.fields.if_not_exists === true) return;
    dropTables(state, (name) => name === table);
    const at = { migration, statement, table };
    state.tables.set(table, { migration, statement });
    const columns = listNodeFields(statement.fields.tableElts, 'ColumnDef');
    // A LIKE clause copies columns that the statement does not name.
    if (listNodeFields(statement.fields.tableElts, 'TableLikeClause').length === 0)
        state.columns.set(
            table,
            columns.map((column) => column.colname ?? ''),
        );
    const inColumns = columns.flatMap((column) =>
        listNodeFields(column.constraints, 'Constraint').map((node) => ({ node, column: column.colname ?? '' })),
    );
    for (const inColumn of inColumns) addConstraint(state, at, inColumn.node, inColumn.column);
    const inTable = listNodeFields(statement.fields.tableElts, 'Constraint');
    for (const node of inTable) addConstraint(state, at, node);
};

export function addColumn(state: SchemaState, at: Location, command: AlterTableCmd): void {
    const column = findNodeFields(command.def, 'ColumnDef');
    state.columns.get(at.table)?.push(column?.colname ?? '');
    const constraints = listNodeFields(column?.constraints, 'Constraint');
    for (const node of constraints) addConstraint(state, at, node, column?.colname ?? '');
}

export function dropColumn(state: SchemaState, at: Location, command: AlterTableCmd): void {
    const name = command.name ?? '';
    const names = state.columns.get(at.table);
    if (names !== undefined)
        state.columns.set(
            at.table,
            names.filter((column) => column !== name),
        );
    dropForeignKeys(state, (key) => key.table === at.table && key.columns.includes(name));
    dropIndexes(state, (index) => index.table === at.table && index.columns.includes(name));
}

export function renameColumn(state: SchemaState, table: string, previous: string | undefined, name: string): void {
    const names = state.columns.get(table);
    if (names !== undefined)
        state.columns.set(
            table,
            names.map((column) => (column === previous ? name : column)),
        );
    const foreignKeys = state.foreignKeys.values().flatMap((keys) => keys.values());
    for (const key of foreignKeys)
        if (key.table === table) key.columns = key.columns.map((column) => (column === previous ? name : column));
    for (const index of state.indexes) {
        if (index.table === table) index.columns = index.columns.map((column) => (column === previous ? name : column));
    }
}

export function renameRelation(state: SchemaState, table: string, renamed: string): void {
    moveEntry(state.tables, table, renamed);
    moveEntry(state.unprotectedViews, table, renamed);
    moveEntry(state.columns, table, renamed);
    moveEntry(state.policies, table, renamed);
    moveEntry(state.foreignKeys, table, renamed);
    if (state.secured.delete(table)) state.secured.add(renamed);
    const foreignKeys = state.foreignKeys.values().flatMap((keys) => keys.values());
    for (const key of foreignKeys) {
        if (key.table === table) key.table = renamed;
        if (key.referencedTable === table) key.referencedTable = renamed;
    }
    const [schema] = splitName(renamed);
    for (const index of state.indexes) {
        if (index.table !== table) continue;
        index.table = renamed;
        index.schema = schema;
    }
}

export function applyViewOptions(
    state: SchemaState,
    view: string,
    options: Node[] | undefined,
    source?: MigrationStatement,
): void {
    const isInvoker = listNodeFields(options, 'DefElem').some(
        (option) =>
            option.defname === SECURITY_INVOKER_OPTION &&
            !DISABLED_OPTION_VALUES.has(findNodeFields(option.arg, 'String')?.sval ?? ''),
    );
    if (isInvoker) state.unprotectedViews.delete(view);
    else if (source !== undefined) state.unprotectedViews.set(view, source);
}

export const applyCreateView: StatementApplier<'ViewStmt'> = (statement, state, migration) => {
    const view = qualifyRelation(statement.fields.view);
    applyViewOptions(state, view, statement.fields.options, { migration, statement });
};

export function dropView(state: SchemaState, view: string): void {
    state.unprotectedViews.delete(view);
}
