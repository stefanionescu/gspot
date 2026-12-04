import type { Constraint } from '@pgsql/types';
import { listNodeFields } from '#cli/parsers/code/sql.ts';
import { qualifyName } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import type { SchemaState, StatementApplier } from '#cli/types/configurations/database.ts';

export const applyCreateIndex: StatementApplier<'IndexStmt'> = (statement, state) => {
    if (statement.fields.whereClause !== undefined) return;
    const columns = listNodeFields(statement.fields.indexParams, 'IndexElem').map((column) => column.name ?? '');
    if (columns.length === 0) return;
    const table = qualifyName(statement.fields.relation?.schemaname, statement.fields.relation?.relname);
    state.indexes.push({
        table,
        schema: statement.fields.relation?.schemaname,
        name: statement.fields.idxname ?? '',
        columns,
        unique: statement.fields.unique === true,
        constraint: '',
    });
};

// A primary or unique key added with USING INDEX takes over an existing unique index, and Postgres renames the index to
// the name of the key. Dropping the key then drops the index.
export function adoptIndex(state: SchemaState, table: string, node: Constraint): void {
    const index = state.indexes.find((other) => other.table === table && other.name === node.indexname);
    if (index === undefined) return;
    index.name = node.conname ?? index.name;
    index.constraint = index.name;
}

export function dropIndexes(state: SchemaState, isDropped: (index: SchemaState['indexes'][number]) => boolean): void {
    state.indexes = state.indexes.filter((index) => !isDropped(index));
}

export function renameIndex(state: SchemaState, previous: string, name: string): void {
    const index = state.indexes.find((otherIndex) => qualifyName(otherIndex.schema, otherIndex.name) === previous);
    if (index === undefined) return;
    index.name = name;
    // Postgres renames the key that owns the index with it.
    if (index.constraint !== '') index.constraint = name;
}
