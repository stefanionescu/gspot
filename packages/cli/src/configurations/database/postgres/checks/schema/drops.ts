import { listNodeFields } from '#cli/parsers/code/sql.ts';
import type { SqlStatement } from '#cli/types/parsers.ts';
import { qualifyName } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import { dropPolicy } from '#cli/configurations/database/postgres/checks/schema/policies.ts';
import { dropFunctions } from '#cli/configurations/database/postgres/checks/schema/functions.ts';
import type { ForeignKey, SchemaState, StatementApplier } from '#cli/types/configurations/database.ts';
import { TYPE_KINDS, FUNCTION_KINDS, SCHEMA_NAME_INDEX } from '#cli/config/configurations/postgres/schema.ts';

import {
    dropTypeGrants,
    dropSchemaGrants,
    dropRelationGrants,
} from '#cli/configurations/database/postgres/checks/schema/grants.ts';

/**
Apply a DROP SCHEMA. Postgres drops the tables, the functions, and the grants in each schema with it.
*/
function dropSchema(statement: SqlStatement<'DropStmt'>, state: SchemaState): void {
    const prefixes = listNodeFields(statement.fields.objects, 'String').map(({ sval = '' }) => `${sval}.`);
    const isInSchemas = (name: string) => prefixes.some((prefix) => name.startsWith(prefix));
    const tables = [...state.tables.keys(), ...state.policies.keys()].filter((table) => isInSchemas(table));
    for (const table of tables) removeTable(state, table);
    for (const [key, { name }] of state.functions) if (isInSchemas(name)) state.functions.delete(key);
    dropSchemaGrants(state, prefixes);
}

// Dropping a table or key with CASCADE drops the foreign keys that reference it.
function dropForeignKeys(state: SchemaState, isDropped: (key: ForeignKey) => boolean): void {
    for (const constraints of state.constraints.values())
        for (const [name, key] of constraints) if (isDropped(key)) constraints.delete(name);
}

export function removeTable(state: SchemaState, table: string): void {
    state.tables.delete(table);
    state.columns.delete(table);
    state.secured.delete(table);
    state.policies.delete(table);
    state.constraints.delete(table);
    state.indexes = state.indexes.filter((index) => index.table !== table);
    dropRelationGrants(state, table);
}

// Dropping a unique index with CASCADE drops the foreign keys that reference its columns, and when it is the primary key,
// those that name no columns. No foreign key references a partial index.
export function dropIndexes(
    state: SchemaState,
    isDropped: (index: SchemaState['indexes'][number]) => boolean,
    { isCascading }: { isCascading: boolean },
): void {
    const dropped = state.indexes.filter((index) => isDropped(index));
    state.indexes = state.indexes.filter((index) => !dropped.includes(index));
    if (!isCascading) return;
    dropForeignKeys(state, (key) =>
        dropped.some(
            (index) =>
                index.unique &&
                index.notNull.length === 0 &&
                key.referencedTable === index.table &&
                (key.referencedColumns.length === 0
                    ? index.primary
                    : new Set(index.columns).symmetricDifference(new Set(key.referencedColumns)).size === 0),
        ),
    );
}

const DROP_APPLIERS: Partial<
    Record<string, (state: SchemaState, name: string, names: string[], options: { isCascading: boolean }) => void>
> = {
    OBJECT_POLICY: dropPolicy,
    OBJECT_TABLE: (state, name, _names, { isCascading }) => {
        removeTable(state, name);
        if (isCascading) dropForeignKeys(state, (key) => key.referencedTable === name);
    },
    OBJECT_VIEW: (state, name) => {
        state.unprotectedViews.delete(name);
        dropRelationGrants(state, name);
    },
    OBJECT_MATVIEW: dropRelationGrants,
    OBJECT_SEQUENCE: dropRelationGrants,
    OBJECT_FOREIGN_TABLE: dropRelationGrants,
    OBJECT_INDEX: (state, name, _names, options) => {
        dropIndexes(state, (index) => qualifyName(index.schema, index.name) === name, options);
    },
};

export const applyDrop: StatementApplier<'DropStmt'> = (statement, state) => {
    const { removeType: droppedKind = '', behavior } = statement.fields;
    if (FUNCTION_KINDS.has(droppedKind)) dropFunctions(statement, state);
    else if (droppedKind === 'OBJECT_SCHEMA') dropSchema(statement, state);
    else if (TYPE_KINDS.has(droppedKind)) dropTypeGrants(statement, state);
    for (const nodeField of listNodeFields(statement.fields.objects, 'List')) {
        const names = listNodeFields(nodeField.items, 'String').map((stringNode) => stringNode.sval ?? '');
        const name = qualifyName(names.at(SCHEMA_NAME_INDEX), names.at(-1));
        DROP_APPLIERS[droppedKind]?.(state, name, names, { isCascading: behavior === 'DROP_CASCADE' });
    }
};
