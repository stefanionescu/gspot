import type { Node, Constraint } from '@pgsql/types';
import { findNodeFields, listNodeFields } from '#cli/parsers/code/sql.ts';
import type { SchemaState, StatementApplier, UnwrappedExpression } from '#cli/types/configurations/postgres.ts';

import {
    INDEX_SUFFIX,
    CASE_COLUMN_NAME,
    EXPRESSION_KEYWORDS,
    EXPRESSION_COLUMN_NAME,
} from '#cli/config/configurations/postgres/schema.ts';
import {
    splitName,
    qualifyName,
    getColumnName,
    qualifyNameList,
    qualifyRelation,
    buildDefaultName,
} from '#cli/configurations/database/postgres/checks/schema/names.ts';

/**
Get the name that an expression gives an index column by itself: the name of a column, of a called function, or of a
keyword. A keyword expression takes the name of its node, or of the operation of a node that stands for several
keywords.
*/
function getOwnName(expression: Node): string | undefined {
    const call = findNodeFields(expression, 'FuncCall');
    if (call !== undefined) return splitName(qualifyNameList(call.funcname))[1];
    // A node holds one entry: its kind, with its fields.
    const [[kind] = ['']] = Object.entries(expression);
    const operation =
        findNodeFields(expression, 'A_Expr')?.kind ?? findNodeFields(expression, 'MinMaxExpr')?.op ?? kind;
    return getColumnName(expression) ?? EXPRESSION_KEYWORDS[operation];
}

/**
Unwrap a COLLATE, a cast, or a CASE around an index expression. The expression inside it, the ELSE of a CASE, names the
column when it names anything. Otherwise a cast names the column after its type, and a CASE names it `case`.
*/
function unwrapExpression(expression: Node | undefined): UnwrappedExpression | undefined {
    const collated = findNodeFields(expression, 'CollateClause');
    if (collated !== undefined) return { inner: collated.arg, name: undefined };
    const cast = findNodeFields(expression, 'TypeCast');
    if (cast !== undefined) return { inner: cast.arg, name: splitName(qualifyNameList(cast.typeName?.names))[1] };
    const choice = findNodeFields(expression, 'CaseExpr');
    return choice === undefined ? undefined : { inner: choice.defresult, name: CASE_COLUMN_NAME };
}

/**
Get the name that Postgres gives an index column of an expression: the name of a column, of a called function, or of a
keyword, inside any COLLATE, cast, or CASE. When that names nothing, the outermost cast or CASE names the column. Here
a subscript or a field selection, and a JSON or XML expression, get `expr`, where Postgres names a subscript after its
array, a field selection after its field, and the others after their keyword.
*/
function getExpressionName(expression: Node | undefined): string {
    let inner = expression;
    let enclosingName: string | undefined;
    for (let unwrapped = unwrapExpression(inner); unwrapped !== undefined; unwrapped = unwrapExpression(inner)) {
        inner = unwrapped.inner;
        enclosingName ??= unwrapped.name;
    }
    const ownName = inner === undefined ? undefined : getOwnName(inner);
    return ownName ?? enclosingName ?? EXPRESSION_COLUMN_NAME;
}

// An index lives in the schema of its table.
export function addIndex(state: SchemaState, index: Omit<SchemaState['indexes'][number], 'schema'>): void {
    state.indexes.push({ ...index, schema: splitName(index.table)[0] });
}

export const applyCreateIndex: StatementApplier<'IndexStmt'> = (statement, state) => {
    if (statement.fields.whereClause !== undefined) return;
    const elements = listNodeFields(statement.fields.indexParams, 'IndexElem');
    if (elements.length === 0) return;
    const table = qualifyRelation(statement.fields.relation);
    // Postgres adds a digit to a column name that the index repeats, so `(a + 1), (b + 1)` gives `t_expr_expr1_idx`
    // where the replay gives `t_expr_expr_idx`. The name also holds the INCLUDE columns, which serve no foreign key.
    const names = [...elements, ...listNodeFields(statement.fields.indexIncludingParams, 'IndexElem')].map(
        ({ name, expr }) => name ?? getExpressionName(expr),
    );
    addIndex(state, {
        table,
        name: statement.fields.idxname ?? buildDefaultName(splitName(table)[1], names, INDEX_SUFFIX),
        // Postgres indexes `((column))` as the column itself.
        columns: elements.map(({ name, expr }) => name ?? getColumnName(expr) ?? ''),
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
