import type { Node, AlterTableCmd } from '@pgsql/types';
import type { SqlStatement } from '#cli/types/parsers/sql.ts';
import { listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import type { WrittenConstraint } from '#cli/types/configurations/postgres/schema.ts';
import { replaceDeclaration } from '#cli/configurations/database/postgres/checks/dependencies/transactions.ts';
import { buildLookup, findDependency } from '#cli/configurations/database/postgres/checks/dependencies/lookup.ts';
import { listKeyColumns, listConstraints } from '#cli/configurations/database/postgres/checks/schema/constraints.ts';

import {
    getTypeName,
    getRelationName,
    buildConstraintName,
} from '#cli/configurations/database/postgres/checks/schema/names.ts';
import type {
    TableWrite,
    QueryContext,
    ForeignAction,
    DependencyStep,
    SqlDeclaration,
    DependencyState,
} from '#cli/types/configurations/postgres/dependencies.ts';

function addForeignAction(
    context: QueryContext,
    table: SqlDeclaration,
    key: WrittenConstraint,
    columns: string[],
): void {
    const { node } = key;
    const { state } = context.trace;
    if (node.pktable === undefined) return;
    const name = getRelationName(node.pktable);
    const origin = context.source.origin(context.source.offset(node.location));
    const lookup = buildLookup({ kind: 'relation', name }, origin, context.search);
    const { declaration } = findDependency(lookup, state);
    if (declaration === undefined) return;
    const keys = listNodeFields(node.pk_attrs, 'String').map((field) => field.sval ?? '');
    state.actions.push({
        name: buildConstraintName(table.name, node, columns),
        child: table.id,
        parent: declaration.id,
        columns,
        keys: keys.length === 0 ? (declaration.primary ?? []) : keys,
        origin,
        constraint: node,
    });
}

function renameField(state: DependencyState, table: SqlDeclaration, from: string, to: string): void {
    const fields = new Map(table.fields);
    const type = fields.get(from);
    if (type === undefined) return;
    fields.delete(from);
    fields.set(to, type);
    const rename = (field: string) => (field === from ? to : field);
    state.actions = state.actions.map((action) => ({
        ...action,
        columns: action.child === table.id ? action.columns.map(rename) : action.columns,
        keys: action.parent === table.id ? action.keys.map(rename) : action.keys,
    }));
    replaceDeclaration(state, { ...table, fields, primary: table.primary?.map(rename) });
}

function changeColumns(state: DependencyState, table: SqlDeclaration, commands: AlterTableCmd[]): void {
    const fields = new Map(table.fields);
    for (const { subtype, name, def } of commands) {
        if (subtype === 'AT_DropConstraint')
            state.actions = state.actions.filter((action) => action.child !== table.id || action.name !== name);
        if (def !== undefined && 'ColumnDef' in def) {
            const column = def.ColumnDef.colname ?? name;
            if (column !== undefined) fields.set(column, getTypeName(def.ColumnDef.typeName));
        }
        if (subtype !== 'AT_DropColumn' || name === undefined) continue;
        fields.delete(name);
        state.actions = state.actions.filter(
            (action) =>
                !(action.child === table.id && action.columns.includes(name)) &&
                !(action.parent === table.id && action.keys.includes(name)),
        );
    }
    if (table.fields !== undefined) replaceDeclaration(state, { ...table, fields });
}

function changeRelation(
    context: QueryContext,
    statement: SqlStatement,
): { table: SqlDeclaration; nodes: Node[] } | undefined {
    if (statement.kind !== 'AlterTableStmt' && statement.kind !== 'RenameStmt') return undefined;
    const relation = statement.fields.relation;
    if (relation === undefined) return undefined;
    const { state } = context.trace;
    const name = getRelationName(relation);
    const origin = context.source.origin(context.source.offset(relation.location));
    const { declaration } = findDependency(buildLookup({ kind: 'relation', name }, origin, context.search), state);
    if (declaration === undefined) return undefined;
    if (statement.kind === 'RenameStmt') {
        const { renameType, subname, newname } = statement.fields;
        if (renameType === 'OBJECT_COLUMN' && subname !== undefined && newname !== undefined)
            renameField(state, declaration, subname, newname);
        if (renameType === 'OBJECT_TABCONSTRAINT' && newname !== undefined)
            state.actions = state.actions.map((action) =>
                action.child === declaration.id && action.name === subname ? { ...action, name: newname } : action,
            );
        return undefined;
    }
    const commands = listNodeFields(statement.fields.cmds, 'AlterTableCmd');
    changeColumns(state, declaration, commands);
    const nodes = commands.flatMap((command) => command.def ?? []);
    const table = state.declarations.get(declaration.name)!.find((entry) => entry.id === declaration.id)!;
    return { table, nodes };
}

/**
CASCADE, SET NULL and SET DEFAULT can write a referencing row. RESTRICT and
NO ACTION only check it. An unchanged key does not propagate an update.
*/
export function getReferentialWrite(write: TableWrite, action: ForeignAction): TableWrite | undefined {
    if (action.parent !== write.table || write.event === 'INSERT' || write.event === 'TRUNCATE') return undefined;
    const { constraint, columns, keys, child, origin } = action;
    const isDeleting = write.event === 'DELETE';
    if (
        !isDeleting &&
        keys.length > 0 &&
        !keys.some((key) => write.columns.includes(key) && !write.unchanged.includes(key))
    )
        return undefined;
    const change = isDeleting ? constraint.fk_del_action : constraint.fk_upd_action;
    if (change !== 'c' && change !== 'n' && change !== 'd') return undefined;
    const event = change === 'c' && isDeleting ? 'DELETE' : 'UPDATE';
    const subset = listNodeFields(constraint.fk_del_set_cols, 'String').map((field) => field.sval ?? '');
    const targets = isDeleting && subset.length > 0 ? subset : columns;
    return { event, columns: targets, unchanged: [], table: child, origin, condition: write.condition };
}

export function changeTable(
    context: QueryContext,
    step: DependencyStep,
    declaration: SqlDeclaration | undefined,
): void {
    const { statement } = step;
    const change =
        statement.kind === 'CreateStmt' && declaration !== undefined
            ? { table: declaration, nodes: statement.fields.tableElts }
            : changeRelation(context, statement);
    if (change === undefined) return;
    for (const key of listConstraints(change.nodes)) {
        if (key.node.contype !== 'CONSTR_FOREIGN') continue;
        addForeignAction(context, change.table, key, listKeyColumns(key.node, key.column));
    }
}
