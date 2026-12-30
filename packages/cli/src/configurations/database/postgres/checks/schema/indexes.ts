import type { Node, Constraint } from '@pgsql/types';
import { listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import { recordRename } from '#cli/configurations/database/postgres/checks/schema/state.ts';

import {
    renameConstraint,
    setConstraintKind,
} from '#cli/configurations/database/postgres/checks/schema/constraints.ts';
import {
    qualifyNameList,
    qualifyRelation,
    buildDefaultName,
} from '#cli/configurations/database/postgres/checks/schema/names.ts';
import type {
    SchemaState,
    StatementApplier,
    MigrationStatement,
    UnwrappedExpression,
} from '#cli/types/configurations/postgres/schema.ts';
import {
    PUBLIC_SCHEMA,
    CASE_COLUMN_NAME,
    EXPRESSION_KEYWORDS,
    DEFAULT_INDEX_SUFFIX,
    EXPRESSION_COLUMN_NAME,
} from '#cli/config/configurations/postgres/schema.ts';

/**
Get the name of the keyword that an expression stands for: the name of its node, or of the operation of a node that
stands for several keywords.
*/
function getKeywordName(expression: Node): string | undefined {
    // A node holds one entry: its kind, with its fields.
    const [[kind] = ['']] = Object.entries(expression);
    if ('A_Expr' in expression) return EXPRESSION_KEYWORDS[expression.A_Expr.kind ?? kind];
    if ('MinMaxExpr' in expression) return EXPRESSION_KEYWORDS[expression.MinMaxExpr.op ?? kind];
    return EXPRESSION_KEYWORDS[kind];
}

/**
Get the name that an expression gives an index column by itself: the name of a column, of a called function, or of a
keyword.
*/
function getOwnName(expression: Node): string | undefined {
    if ('FuncCall' in expression) {
        const callName = qualifyNameList(expression.FuncCall.funcname);
        return callName.slice(callName.indexOf('.') + 1);
    }
    // A column reference ends with the column, after any table, schema, and database that it names.
    const column =
        'ColumnRef' in expression ? listNodeFields(expression.ColumnRef.fields, 'String').at(-1)?.sval : undefined;
    return column ?? getKeywordName(expression);
}

/**
Unwrap a COLLATE, a cast, or a CASE around an index expression. The expression inside it, the ELSE of a CASE, names the
column when it names anything. Otherwise a cast names the column after its type, and a CASE names it `case`.
*/
function unwrapExpression(expression: Node | undefined): UnwrappedExpression | undefined {
    if (expression === undefined) return undefined;
    if ('CollateClause' in expression) return { inner: expression.CollateClause.arg, name: undefined };
    if ('TypeCast' in expression) {
        const typeName = qualifyNameList(expression.TypeCast.typeName?.names);
        return { inner: expression.TypeCast.arg, name: typeName.slice(typeName.indexOf('.') + 1) };
    }
    return 'CaseExpr' in expression ? { inner: expression.CaseExpr.defresult, name: CASE_COLUMN_NAME } : undefined;
}

/**
Get the name that PostgreSQL gives an index column of an expression: the name of a column, of a called function, or of a
keyword, inside any COLLATE, cast, or CASE. When that names nothing, the outermost cast or CASE names the column. Here
a subscript or a field selection, and a JSON or XML expression, get `expr`, where PostgreSQL names a subscript after its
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

export const applyCreateIndex: StatementApplier<'IndexStmt'> = (statement, state) => {
    const elements = listNodeFields(statement.fields.indexParams, 'IndexElem');
    if (elements.length === 0) return;
    const table = qualifyRelation(statement.fields.relation);
    const dot = table.indexOf('.');
    // PostgreSQL adds a digit to a column name that the index repeats, so `(a + 1), (b + 1)` gives `t_expr_expr1_idx`
    // where the replay gives `t_expr_expr_idx`. The name also holds the INCLUDE columns, which serve no foreign key.
    const names = [...elements, ...listNodeFields(statement.fields.indexIncludingParams, 'IndexElem')].map(
        ({ name, expr }) => name ?? getExpressionName(expr),
    );
    state.indexes.push({
        table,
        partial: statement.fields.whereClause !== undefined,
        name: statement.fields.idxname ?? buildDefaultName(table.slice(dot + 1), names, DEFAULT_INDEX_SUFFIX),
        // PostgreSQL indexes `((column))` as the column itself.
        columns: elements.map(
            ({ name, expr }) =>
                name ??
                listNodeFields(
                    expr !== undefined && 'ColumnRef' in expr ? expr.ColumnRef.fields : undefined,
                    'String',
                ).at(-1)?.sval ??
                '',
        ),
        unique: statement.fields.unique === true,
        constraint: '',
        // An index lives in the schema of its table.
        schema: table.slice(0, dot),
    });
};

// A primary or unique key added with USING INDEX takes over an existing unique index, and PostgreSQL renames the index to
// the name of the key. Dropping the key then drops the index.
export function adoptIndex(state: SchemaState, table: string, node: Constraint): void {
    const index = state.indexes.find((other) => other.table === table && other.name === node.indexname);
    if (index === undefined) return;
    index.name = node.conname ?? index.name;
    index.constraint = index.name;
    setConstraintKind(state, table, index.name, node.contype ?? '');
}

export function renameIndex(state: SchemaState, previous: string, name: string, source: MigrationStatement): void {
    const index = state.indexes.find(
        (otherIndex) =>
            `${otherIndex.schema === '' ? PUBLIC_SCHEMA : otherIndex.schema}.${otherIndex.name}` === previous,
    );
    if (index === undefined) return;
    // A constraint and its backing index change name together.
    if (index.constraint !== '') {
        renameConstraint(state, { ...source, table: index.table }, index.constraint, name);
        return;
    }
    recordRename(state, source, { kind: 'index', table: index.table, name, unique: index.unique });
    index.name = name;
}
