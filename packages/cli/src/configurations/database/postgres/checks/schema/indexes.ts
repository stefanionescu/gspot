import type { Node } from '@pgsql/types';
import { findNodeFields, listNodeFields } from '#cli/parsers/code/sql.ts';
import type { StatementApplier } from '#cli/types/configurations/database.ts';
import { qualifyName } from '#cli/configurations/database/postgres/checks/schema/names.ts';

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
