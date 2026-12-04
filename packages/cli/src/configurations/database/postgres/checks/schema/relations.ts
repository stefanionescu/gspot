import type { Node, AlterTableCmd } from '@pgsql/types';
import { findNodeFields, listNodeFields } from '#cli/parsers/code/sql.ts';
import { qualifyName } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import { dropIndexes } from '#cli/configurations/database/postgres/checks/schema/indexes.ts';
import { addConstraint } from '#cli/configurations/database/postgres/checks/schema/constraints.ts';
import { DISABLED_OPTION_VALUES, SECURITY_INVOKER_OPTION } from '#cli/config/configurations/postgres/schema.ts';
import type { Location, SchemaState, SourceStatement, StatementApplier } from '#cli/types/configurations/database.ts';

export function removeTable(state: SchemaState, table: string): void {
    state.tables.delete(table);
    state.columns.delete(table);
    state.secured.delete(table);
    state.policies.delete(table);
    state.constraints.delete(table);
    state.indexes = state.indexes.filter((index) => index.table !== table);
}

export const applyCreateTable: StatementApplier<'CreateStmt'> = (statement, state, migration) => {
    const table = qualifyName(statement.fields.relation?.schemaname, statement.fields.relation?.relname);
    if (state.tables.has(table) && statement.fields.if_not_exists === true) return;
    removeTable(state, table);
    const at = { migration, statement, table };
    state.tables.set(table, { path: migration.path, offset: statement.start, text: migration.text });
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
    const constraints = state.constraints.get(at.table);
    if (constraints !== undefined)
        for (const [key, constraint] of constraints) if (constraint.columns.includes(name)) constraints.delete(key);
    dropIndexes(
        state,
        (index) => index.table === at.table && [...index.columns, ...index.notNull, ...index.included].includes(name),
        {
            isCascading: command.behavior === 'DROP_CASCADE',
        },
    );
}

export function renameColumn(state: SchemaState, table: string, previous: string | undefined, name: string): void {
    const names = state.columns.get(table);
    if (names !== undefined)
        state.columns.set(
            table,
            names.map((column) => (column === previous ? name : column)),
        );
    const foreignKeys = state.constraints.values().flatMap((keys) => keys.values());
    for (const key of foreignKeys) {
        if (key.table === table) key.columns = key.columns.map((column) => (column === previous ? name : column));
        if (key.referencedTable === table)
            key.referencedColumns = key.referencedColumns.map((column) => (column === previous ? name : column));
    }
    for (const index of state.indexes) {
        if (index.table !== table) continue;
        index.columns = index.columns.map((column) => (column === previous ? name : column));
        index.notNull = index.notNull.map((column) => (column === previous ? name : column));
        index.included = index.included.map((column) => (column === previous ? name : column));
    }
}

export function renameTable(state: SchemaState, table: string, renamed: string): void {
    const source = state.tables.get(table);
    if (source !== undefined) {
        state.tables.set(renamed, source);
        state.tables.delete(table);
    }
    const names = state.columns.get(table);
    if (names !== undefined) {
        state.columns.set(renamed, names);
        state.columns.delete(table);
    }
    if (state.secured.delete(table)) state.secured.add(renamed);
    const policies = state.policies.get(table);
    if (policies !== undefined) {
        state.policies.set(renamed, policies);
        state.policies.delete(table);
    }
    const constraints = state.constraints.get(table);
    if (constraints !== undefined) {
        state.constraints.set(
            renamed,
            new Map([...constraints].map(([constraint, key]) => [constraint, { ...key, table: renamed }])),
        );
        state.constraints.delete(table);
    }
    const foreignKeys = state.constraints.values().flatMap((keys) => keys.values());
    for (const key of foreignKeys) if (key.referencedTable === table) key.referencedTable = renamed;
    state.indexes = state.indexes.map((index) =>
        index.table === table ? { ...index, table: renamed, schema: renamed.slice(0, renamed.indexOf('.')) } : index,
    );
}

export function applyViewOptions(
    state: SchemaState,
    view: string,
    options: Node[] | undefined,
    source?: SourceStatement,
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
    const view = qualifyName(statement.fields.view?.schemaname, statement.fields.view?.relname);
    applyViewOptions(state, view, statement.fields.options, {
        path: migration.path,
        offset: statement.start,
        text: migration.text,
    });
};
