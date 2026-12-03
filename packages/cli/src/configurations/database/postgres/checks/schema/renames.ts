import { qualifyName } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import type { SchemaState, StatementApplier } from '#cli/types/configurations/database.ts';
import { FUNCTION_KINDS, RELATION_KINDS } from '#cli/config/configurations/postgres/schema.ts';
import { moveFunctions } from '#cli/configurations/database/postgres/checks/schema/functions.ts';

import {
    renameOwnerColumn,
    moveOwnedSequences,
    renameRelationGrants,
} from '#cli/configurations/database/postgres/checks/schema/grants.ts';

function renameColumn(state: SchemaState, table: string, previous: string | undefined, name: string): void {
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

function renameConstraint(state: SchemaState, table: string, previous: string, name: string): void {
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

function renamePolicy(state: SchemaState, table: string, previous: string, name: string): void {
    const policies = state.policies.get(table);
    const policy = policies?.get(previous);
    if (policy === undefined) return;
    policies?.delete(previous);
    policies?.set(name, policy);
}

function renameIndex(state: SchemaState, previous: string, name: string): void {
    const index = state.indexes.find((otherIndex) => qualifyName(otherIndex.schema, otherIndex.name) === previous);
    if (index === undefined) return;
    index.name = name;
    // Postgres renames the key that owns the index with it.
    if (index.constraint !== '') index.constraint = name;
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
    renameRelationGrants(state, table, renamed);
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

export const applyRename: StatementApplier<'RenameStmt'> = (statement, state) => {
    const { relation = {}, newname: name = '', subname: previous = '', renameType = '' } = statement.fields;
    const table = qualifyName(relation.schemaname, relation.relname);
    if (FUNCTION_KINDS.has(renameType)) moveFunctions(state, statement.fields);
    if (RELATION_KINDS.has(renameType)) {
        renameTable(state, table, qualifyName(relation.schemaname, name));
        return;
    }
    switch (renameType) {
        case 'OBJECT_INDEX': {
            renameIndex(state, table, name);
            break;
        }
        case 'OBJECT_TABCONSTRAINT': {
            renameConstraint(state, table, previous, name);
            break;
        }
        case 'OBJECT_COLUMN': {
            renameColumn(state, table, previous, name);
            renameOwnerColumn(state, table, previous, name);
            break;
        }
        case 'OBJECT_POLICY': {
            renamePolicy(state, table, previous, name);
            break;
        }
        default: {
            break;
        }
    }
};

/**
Apply an ALTER ... SET SCHEMA of a relation or a function. A table takes the sequences that it owns along.
*/
export const applySetSchema: StatementApplier<'AlterObjectSchemaStmt'> = ({ fields }, state) => {
    const { objectType = '', relation } = fields;
    if (FUNCTION_KINDS.has(objectType)) moveFunctions(state, fields);
    if (!RELATION_KINDS.has(objectType)) return;
    renameTable(
        state,
        qualifyName(relation?.schemaname, relation?.relname),
        qualifyName(fields.newschema, relation?.relname),
    );
    moveOwnedSequences(state, fields);
};
