import type { Node, Constraint } from '@pgsql/types';
import type { SqlStatement } from '#cli/types/parsers.ts';
import { findNodeFields, listNodeFields } from '#cli/parsers/code/sql.ts';
import type { SqlStatementVisitors } from '#cli/types/configurations/shared.ts';
import { applyCreateIndex } from '#cli/configurations/database/postgres/checks/schema/indexes.ts';
import { applyRename, renameTable } from '#cli/configurations/database/postgres/checks/schema/renames.ts';
import { qualifyName, buildDefaultName } from '#cli/configurations/database/postgres/checks/schema/names.ts';

import {
    dropPolicy,
    applyAlterPolicy,
    applyCreatePolicy,
} from '#cli/configurations/database/postgres/checks/schema/policies.ts';
import {
    SCHEMA_NAME_INDEX,
    CONSTRAINT_SUFFIXES,
    DISABLED_OPTION_VALUES,
    SECURITY_INVOKER_OPTION,
} from '#cli/config/configurations/postgres/schema.ts';
import {
    dropFunctions,
    applyAlterFunction,
    applyFunctionGrant,
    applyCreateFunction,
    applyDefaultFunctionPrivileges,
} from '#cli/configurations/database/postgres/checks/schema/functions.ts';
import type {
    Schema,
    Location,
    Migration,
    ForeignKey,
    TableIndex,
    SchemaState,
    SourceStatement,
    StatementApplier,
    SchemaAlterations,
} from '#cli/types/configurations/database.ts';

function removeTable(state: SchemaState, table: string): void {
    state.tables.delete(table);
    state.columns.delete(table);
    state.secured.delete(table);
    state.policies.delete(table);
    state.constraints.delete(table);
    state.indexes = state.indexes.filter((index) => index.table !== table);
}

function applyViewOptions(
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

function listConstraintNames(state: SchemaState, schema: string): Set<string> {
    const isInSchema = (table: string) => table.slice(0, table.indexOf('.')) === schema;
    const keyNames = state.constraints
        .entries()
        .filter(([table]) => isInSchema(table))
        .flatMap(([, constraints]) => constraints.keys());
    const indexNames = state.indexes
        .filter((index) => index.constraint !== '' && isInSchema(index.table))
        .map((index) => index.constraint);
    return new Set([...keyNames, ...indexNames]);
}

// Postgres adds 1, 2, and so on to the label of a default name that another constraint of the schema has.
function buildConstraintName(state: SchemaState, table: string, node: Constraint, keys: string[]): string {
    const constraintName = node.conname ?? '';
    if (constraintName !== '') return constraintName;
    const taken = listConstraintNames(state, table.slice(0, table.indexOf('.')));
    const tableName = table.slice(table.indexOf('.') + 1);
    const columns = node.contype === 'CONSTR_PRIMARY' ? [] : keys;
    const label = CONSTRAINT_SUFFIXES[node.contype ?? ''] ?? '';
    let name = buildDefaultName(tableName, columns, label);
    for (let pass = 1; taken.has(name); pass += 1)
        name = buildDefaultName(tableName, columns, `${label}${String(pass)}`);
    return name;
}

function addForeignKey(state: SchemaState, location: Location, node: Constraint, columns: string[]): void {
    const constraints = state.constraints.get(location.table) ?? new Map<string, ForeignKey>();
    constraints.set(buildConstraintName(state, location.table, node, columns), {
        table: location.table,
        columns,
        referencedTable: qualifyName(node.pktable?.schemaname, node.pktable?.relname),
        referencedColumns: listNodeFields(node.pk_attrs, 'String').map((stringNode) => stringNode.sval ?? ''),
        path: location.migration.path,
        offset: location.statement.start,
        text: location.migration.text,
    });
    state.constraints.set(location.table, constraints);
}

// Dropping a table or key with CASCADE drops the foreign keys that reference it.
function dropForeignKeys(state: SchemaState, isDropped: (key: ForeignKey) => boolean): void {
    for (const constraints of state.constraints.values())
        for (const [name, key] of constraints) if (isDropped(key)) constraints.delete(name);
}

// A primary or unique key added with USING INDEX takes over an existing unique index, and Postgres renames the index to
// the name of the key. Dropping the key then drops the index.
function adoptIndex(state: SchemaState, table: string, node: Constraint): void {
    const index = state.indexes.find((other) => other.table === table && other.name === node.indexname);
    if (index === undefined) return;
    index.name = node.conname ?? index.name;
    index.constraint = index.name;
    index.primary = node.contype === 'CONSTR_PRIMARY';
}

function addConstraint(state: SchemaState, location: Location, node: Constraint, column?: string): void {
    const kind = node.contype ?? '';
    if (!Reflect.has(CONSTRAINT_SUFFIXES, kind)) return;
    const { keys, columns } =
        column === undefined
            ? {
                  keys: listNodeFields(node.keys, 'String').map((stringNode) => stringNode.sval ?? ''),
                  columns: listNodeFields(node.fk_attrs, 'String').map((stringNode) => stringNode.sval ?? ''),
              }
            : { keys: [column], columns: [column] };
    if (kind === 'CONSTR_FOREIGN') addForeignKey(state, location, node, columns);
    else if (keys.length > 0) {
        const name = buildConstraintName(state, location.table, node, keys);
        state.indexes.push({
            table: location.table,
            schema: location.table.slice(0, location.table.indexOf('.')),
            name,
            columns: keys,
            notNull: [],
            unique: true,
            constraint: name,
            primary: kind === 'CONSTR_PRIMARY',
        });
    }
}

const applyCreateTable: StatementApplier<'CreateStmt'> = (statement, state, migration) => {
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

const ALTERATIONS: SchemaAlterations = {
    AT_EnableRowSecurity: (state, at) => state.secured.add(at.table),
    AT_DisableRowSecurity: (state, at) => state.secured.delete(at.table),
    AT_DropConstraint: (state, at, command) => {
        const name = command.name ?? '';
        state.constraints.get(at.table)?.delete(name);
        const key = state.indexes.find((index) => index.table === at.table && index.constraint === name);
        state.indexes = state.indexes.filter((index) => index !== key);
        if (key === undefined || command.behavior !== 'DROP_CASCADE') return;
        dropForeignKeys(
            state,
            (foreignKey) =>
                foreignKey.referencedTable === at.table &&
                (foreignKey.referencedColumns.length === 0
                    ? key.primary
                    : new Set(key.columns).symmetricDifference(new Set(foreignKey.referencedColumns)).size === 0),
        );
    },
    AT_AddColumn: (state, at, command) => {
        const column = findNodeFields(command.def, 'ColumnDef');
        state.columns.get(at.table)?.push(column?.colname ?? '');
        const constraints = listNodeFields(column?.constraints, 'Constraint');
        for (const node of constraints) addConstraint(state, at, node, column?.colname ?? '');
    },
    AT_DropColumn: (state, at, command) => {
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
        state.indexes = state.indexes.filter(
            (index) => index.table !== at.table || ![...index.columns, ...index.notNull].includes(name),
        );
    },
    AT_AddConstraint: (state, at, command) => {
        const node = findNodeFields(command.def, 'Constraint');
        if (node?.indexname !== undefined) adoptIndex(state, at.table, node);
        else if (node !== undefined) addConstraint(state, at, node);
    },
    AT_SetRelOptions: (state, at, command) => {
        applyViewOptions(state, at.table, findNodeFields(command.def, 'List')?.items);
    },
};

const applyAlterTable: StatementApplier<'AlterTableStmt'> = (statement, state, migration) => {
    const at: Location = {
        migration,
        statement,
        table: qualifyName(statement.fields.relation?.schemaname, statement.fields.relation?.relname),
    };
    for (const command of listNodeFields(statement.fields.cmds, 'AlterTableCmd'))
        if (command.subtype !== undefined) ALTERATIONS[command.subtype]?.(state, at, command);
};

const DROP_APPLIERS: Partial<
    Record<string, (state: SchemaState, name: string, names: string[], isCascading: boolean) => void>
> = {
    OBJECT_POLICY: dropPolicy,
    OBJECT_TABLE: (state, name, _names, isCascading) => {
        removeTable(state, name);
        if (isCascading) dropForeignKeys(state, (key) => key.referencedTable === name);
    },
    OBJECT_VIEW: (state, name) => {
        state.unprotectedViews.delete(name);
    },
    OBJECT_INDEX: (state, name) => {
        state.indexes = state.indexes.filter((index) => qualifyName(index.schema, index.name) !== name);
    },
};

const applyDrop: StatementApplier<'DropStmt'> = (statement, state) => {
    const { removeType: droppedKind = '', behavior } = statement.fields;
    if (droppedKind === 'OBJECT_FUNCTION') dropFunctions(statement, state);
    for (const nodeField of listNodeFields(statement.fields.objects, 'List')) {
        const names = listNodeFields(nodeField.items, 'String').map((stringNode) => stringNode.sval ?? '');
        const name = qualifyName(names.at(SCHEMA_NAME_INDEX), names.at(-1));
        DROP_APPLIERS[droppedKind]?.(state, name, names, behavior === 'DROP_CASCADE');
    }
};

const STATEMENT_APPLIERS: SqlStatementVisitors<void, [SchemaState, Migration]> = {
    DropStmt: applyDrop,
    CreateStmt: applyCreateTable,
    AlterTableStmt: applyAlterTable,
    ViewStmt: (statement, state, migration) => {
        const view = qualifyName(statement.fields.view?.schemaname, statement.fields.view?.relname);
        applyViewOptions(state, view, statement.fields.options, {
            path: migration.path,
            offset: statement.start,
            text: migration.text,
        });
    },
    CreateFunctionStmt: applyCreateFunction,
    AlterFunctionStmt: applyAlterFunction,
    GrantStmt: applyFunctionGrant,
    AlterDefaultPrivilegesStmt: applyDefaultFunctionPrivileges,
    CreatePolicyStmt: applyCreatePolicy,
    AlterPolicyStmt: applyAlterPolicy,
    RenameStmt: applyRename,
    AlterObjectSchemaStmt: ({ fields }, state) => {
        if (fields.objectType === 'OBJECT_TABLE')
            renameTable(
                state,
                qualifyName(fields.relation?.schemaname, fields.relation?.relname),
                qualifyName(fields.newschema, fields.relation?.relname),
            );
    },
    IndexStmt: applyCreateIndex,
};

export function buildDatabaseSchema(migrations: Migration[]): Schema {
    const state: SchemaState = {
        indexes: [],
        constraints: new Map(),
        tables: new Map(),
        secured: new Set(),
        unprotectedViews: new Map(),
        policies: new Map(),
        functions: new Map(),
        columns: new Map(),
        publicCallDefaults: { global: true, schemas: new Set() },
    };
    for (const migration of migrations)
        for (const statement of migration.statements) {
            const apply = STATEMENT_APPLIERS[statement.kind] as StatementApplier<SqlStatement['kind']> | undefined;
            apply?.(statement, state, migration);
        }
    const foreignKeys = state.constraints
        .values()
        .flatMap((constraints) => constraints.entries().map(([name, key]) => ({ ...key, name })))
        .toArray();
    const indexed = new Map<string, TableIndex[]>();
    for (const index of state.indexes) {
        const indexes = indexed.get(index.table) ?? [];
        indexes.push({ columns: index.columns, notNull: index.notNull, unique: index.unique });
        indexed.set(index.table, indexes);
    }
    return {
        tables: state.tables,
        secured: state.secured,
        unprotectedViews: state.unprotectedViews,
        foreignKeys,
        indexed,
        policies: state.policies,
        functions: state.functions,
        columns: state.columns,
    };
}
