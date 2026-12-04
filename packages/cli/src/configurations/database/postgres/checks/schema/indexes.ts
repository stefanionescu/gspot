import type { Node, Constraint } from '@pgsql/types';
import { findNodeFields, listNodeFields } from '#cli/parsers/code/sql.ts';
import { qualifyName } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import type { SchemaState, StatementApplier } from '#cli/types/configurations/database.ts';
import { dropForeignKeys } from '#cli/configurations/database/postgres/checks/schema/foreign-keys.ts';

function listConjuncts(predicate: Node): Node[] {
    const joined = findNodeFields(predicate, 'BoolExpr');
    return joined?.boolop === 'AND_EXPR'
        ? (joined.args ?? []).flatMap((argument) => listConjuncts(argument))
        : [predicate];
}

// The replay keeps a partial index only when its predicate is IS NOT NULL tests of columns joined by AND. The equality
// of a foreign key lookup implies such a predicate, so Postgres can use the index for that lookup.
function listNotNullColumns(predicate: Node | undefined): string[] | undefined {
    if (predicate === undefined) return [];
    const columns = listConjuncts(predicate).map((conjunct) => {
        const test = findNodeFields(conjunct, 'NullTest');
        return test?.nulltesttype === 'IS_NOT_NULL'
            ? listNodeFields(findNodeFields(test.arg, 'ColumnRef')?.fields, 'String').at(-1)?.sval
            : undefined;
    });
    return columns.every((column): column is string => column !== undefined) ? columns : undefined;
}

export const applyCreateIndex: StatementApplier<'IndexStmt'> = (statement, state) => {
    const notNull = listNotNullColumns(statement.fields.whereClause);
    if (notNull === undefined) return;
    const columns = listNodeFields(statement.fields.indexParams, 'IndexElem').map((column) => column.name ?? '');
    if (columns.length === 0) return;
    const table = qualifyName(statement.fields.relation?.schemaname, statement.fields.relation?.relname);
    state.indexes.push({
        table,
        schema: statement.fields.relation?.schemaname,
        name: statement.fields.idxname ?? '',
        columns,
        notNull,
        unique: statement.fields.unique === true,
        constraint: '',
        primary: false,
        included: listNodeFields(statement.fields.indexIncludingParams, 'IndexElem').map((column) => column.name ?? ''),
    });
};

// A primary or unique key added with USING INDEX takes over an existing unique index, and Postgres renames the index to
// the name of the key. Dropping the key then drops the index.
export function adoptIndex(state: SchemaState, table: string, node: Constraint): void {
    const index = state.indexes.find((other) => other.table === table && other.name === node.indexname);
    if (index === undefined) return;
    index.name = node.conname ?? index.name;
    index.constraint = index.name;
    index.primary = node.contype === 'CONSTR_PRIMARY';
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

export function renameIndex(state: SchemaState, previous: string, name: string): void {
    const index = state.indexes.find((otherIndex) => qualifyName(otherIndex.schema, otherIndex.name) === previous);
    if (index === undefined) return;
    index.name = name;
    // Postgres renames the key that owns the index with it.
    if (index.constraint !== '') index.constraint = name;
}
