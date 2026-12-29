import type { Node, AlterTableCmd } from '@pgsql/types';
import type { SqlStatement, SqlNodeFields } from '#cli/types/parsers/sql.ts';
import { walkSqlNodes, listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import type { WrittenConstraint } from '#cli/types/configurations/postgres/schema.ts';
import { replaceDeclaration } from '#cli/configurations/database/postgres/checks/dependencies/transactions.ts';
import { buildLookup, matchDependency } from '#cli/configurations/database/postgres/checks/dependencies/lookup.ts';
import { listKeyColumns, listConstraints } from '#cli/configurations/database/postgres/checks/schema/constraints.ts';

import {
    getTypeName,
    getRelationName,
    buildConstraintName,
} from '#cli/configurations/database/postgres/checks/schema/names.ts';
import type {
    RowTrigger,
    TableWrite,
    QueryContext,
    ForeignAction,
    DependencyStep,
    SqlDeclaration,
    DependencyState,
} from '#cli/types/configurations/postgres/dependencies.ts';

function getColumnTypes(nodes: Node[] | undefined): Map<string, string> | undefined {
    if (listNodeFields(nodes, 'TableLikeClause').length > 0) return undefined;
    const columns = listNodeFields(nodes, 'ColumnDef');
    return new Map(columns.map((column) => [column.colname ?? '', getTypeName(column.typeName)]));
}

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
    const { declaration } = matchDependency(lookup, state);
    if (declaration === undefined) return;
    const keys = listNodeFields(node.pk_attrs, 'String').map((field) => field.sval ?? '');
    state.actions.push({
        name: buildConstraintName(table.name, node, columns),
        child: table.id,
        parent: declaration.id,
        columns,
        keys: keys.length === 0 ? (declaration.primary ?? []) : keys,
        origin,
        onDelete: node.fk_del_action,
        onUpdate: node.fk_upd_action,
        columnsOnDelete: listNodeFields(node.fk_del_set_cols, 'String').map((field) => field.sval ?? ''),
    });
}

// UPDATE OF and WHEN bind to column numbers. The cached parse tree and any
// open savepoints still need the names they started with.
function renameTriggerColumn(trigger: RowTrigger, from: string, to: string): RowTrigger {
    const fields = structuredClone(trigger.fields);
    for (const field of listNodeFields(fields.columns, 'String')) {
        if (field.sval === from) field.sval = to;
    }
    for (const [kind, node] of walkSqlNodes(fields.whenClause)) {
        if (kind !== 'ColumnRef') continue;
        const reference: SqlNodeFields['ColumnRef'] = node;
        const column = listNodeFields(reference.fields, 'String')[1];
        if (column?.sval === from) column.sval = to;
    }
    return { ...trigger, fields };
}

function renameColumn(state: DependencyState, table: SqlDeclaration, from: string, to: string): void {
    const fields = new Map(table.fields);
    const type = fields.get(from);
    if (type === undefined) return;
    fields.delete(from);
    fields.set(to, type);
    function rename(columns: string[]): string[] {
        if (!columns.includes(from)) return columns;
        const changed = [...columns];
        changed[changed.indexOf(from)] = to;
        return changed;
    }
    state.actions = state.actions.map((action) => ({
        ...action,
        columns: action.child === table.id ? rename(action.columns) : action.columns,
        columnsOnDelete: action.child === table.id ? rename(action.columnsOnDelete) : action.columnsOnDelete,
        keys: action.parent === table.id ? rename(action.keys) : action.keys,
    }));
    for (const [key, trigger] of state.triggers) {
        if (trigger.relation.id === table.id) state.triggers.set(key, renameTriggerColumn(trigger, from, to));
    }
    replaceDeclaration(state, {
        ...table,
        fields,
        primary: table.primary === undefined ? undefined : rename(table.primary),
    });
}

function setColumn(fields: Map<string, string>, command: AlterTableCmd): void {
    const { def, name } = command;
    if (def === undefined || !('ColumnDef' in def)) return;
    const column = def.ColumnDef.colname ?? name;
    if (column !== undefined) fields.set(column, getTypeName(def.ColumnDef.typeName));
}

function changeColumns(state: DependencyState, table: SqlDeclaration, commands: AlterTableCmd[]): SqlDeclaration {
    const fields = new Map(table.fields);
    for (const command of commands) {
        const { subtype, name } = command;
        if (subtype === 'AT_DropConstraint')
            state.actions = state.actions.filter((action) => action.child !== table.id || action.name !== name);
        setColumn(fields, command);
        if (subtype !== 'AT_DropColumn' || name === undefined) continue;
        fields.delete(name);
        state.actions = state.actions.filter(
            (action) =>
                !(action.child === table.id && action.columns.includes(name)) &&
                !(action.parent === table.id && action.keys.includes(name)),
        );
    }
    if (table.fields === undefined) return table;
    const primary = table.primary?.every((name) => fields.has(name)) === true ? table.primary : undefined;
    const updated = { ...table, fields, primary };
    replaceDeclaration(state, updated);
    return updated;
}

function renameTableMember(state: DependencyState, table: SqlDeclaration, statement: SqlStatement<'RenameStmt'>): void {
    const { renameType, subname, newname } = statement.fields;
    if (newname === undefined || subname === undefined) return;
    if (renameType === 'OBJECT_COLUMN') renameColumn(state, table, subname, newname);
    if (renameType !== 'OBJECT_TABCONSTRAINT') return;
    state.actions = state.actions.map((action) =>
        action.child === table.id && action.name === subname ? { ...action, name: newname } : action,
    );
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
    const { declaration } = matchDependency(buildLookup({ kind: 'relation', name }, origin, context.search), state);
    if (declaration === undefined) return undefined;
    if (statement.kind === 'RenameStmt') {
        renameTableMember(state, declaration, statement);
        return undefined;
    }
    const commands = listNodeFields(statement.fields.cmds, 'AlterTableCmd');
    const table = changeColumns(state, declaration, commands);
    const nodes = commands.flatMap((command) => command.def ?? []);
    return { table, nodes };
}

function getForeignAction(write: TableWrite, action: ForeignAction): string | undefined {
    if (action.parent !== write.table) return undefined;
    if (write.event === 'DELETE') return action.onDelete;
    if (write.event !== 'UPDATE') return undefined;
    if (action.keys.length === 0 || action.keys.some((key) => canChange(write, key))) return action.onUpdate;
    return undefined;
}

export function canChange(write: TableWrite, column: string): boolean {
    if (write.event !== 'UPDATE') return true;
    if (!write.columns.includes(column)) return false;
    return !write.unchanged.includes(column);
}

/**
CASCADE, SET NULL and SET DEFAULT can write a referencing row. RESTRICT and
NO ACTION only check it. An unchanged key does not propagate an update.
*/
export function getReferentialWrite(write: TableWrite, action: ForeignAction): TableWrite | undefined {
    const change = getForeignAction(write, action);
    if (change === undefined || !['c', 'n', 'd'].includes(change)) return undefined;
    const { columnsOnDelete, columns, child, origin } = action;
    const isDeleting = write.event === 'DELETE';
    const event = change === 'c' && isDeleting ? 'DELETE' : 'UPDATE';
    const targets = isDeleting && columnsOnDelete.length > 0 ? columnsOnDelete : columns;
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

export function getTableColumns(statement: SqlStatement): Pick<SqlDeclaration, 'fields' | 'primary'> {
    if (statement.kind !== 'CreateStmt') return { fields: undefined };
    const nodes = statement.fields.tableElts;
    const key = listConstraints(nodes).find(({ node }) => node.contype === 'CONSTR_PRIMARY');
    const primary = key === undefined ? undefined : listKeyColumns(key.node, key.column);
    return { fields: getColumnTypes(nodes), primary };
}
