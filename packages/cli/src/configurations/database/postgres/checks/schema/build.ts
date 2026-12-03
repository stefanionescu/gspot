import type { Node, Constraint } from '@pgsql/types';
import type { SqlStatement } from '#cli/types/parsers.ts';
import { findNodeFields, listNodeFields } from '#cli/parsers/code/sql.ts';
import type { SqlStatementVisitors } from '#cli/types/configurations/shared.ts';
import { applyCreateIndex } from '#cli/configurations/database/postgres/checks/schema/indexes.ts';
import { applyRename, applySetSchema } from '#cli/configurations/database/postgres/checks/schema/renames.ts';
import { qualifyName, buildConstraintName } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import { applyDrop, dropIndexes, removeTable } from '#cli/configurations/database/postgres/checks/schema/drops.ts';
import { applyAlterPolicy, applyCreatePolicy } from '#cli/configurations/database/postgres/checks/schema/policies.ts';

import {
    CONSTRAINT_SUFFIXES,
    DISABLED_OPTION_VALUES,
    SECURITY_INVOKER_OPTION,
} from '#cli/config/configurations/postgres/schema.ts';
import {
    applyAlterFunction,
    applyFunctionGrant,
    applyCreateFunction,
    applyDefaultFunctionPrivileges,
} from '#cli/configurations/database/postgres/checks/schema/functions.ts';
import {
    applyGrantAll,
    addOwnedSequences,
    dropOwnedSequences,
    applySequenceOwner,
    applyDefaultGrantAll,
} from '#cli/configurations/database/postgres/checks/schema/grants.ts';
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
            included: listNodeFields(node.including, 'String').map((stringNode) => stringNode.sval ?? ''),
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
    addOwnedSequences(state, table, columns);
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
        dropIndexes(state, (index) => index.table === at.table && index.constraint === name, {
            isCascading: command.behavior === 'DROP_CASCADE',
        });
    },
    AT_AddColumn: (state, at, command) => {
        const column = findNodeFields(command.def, 'ColumnDef');
        state.columns.get(at.table)?.push(column?.colname ?? '');
        addOwnedSequences(state, at.table, [column]);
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
        dropIndexes(
            state,
            (index) =>
                index.table === at.table && [...index.columns, ...index.notNull, ...index.included].includes(name),
            {
                isCascading: command.behavior === 'DROP_CASCADE',
            },
        );
        dropOwnedSequences(state, ({ table, column }) => table === at.table && column === name);
    },
    AT_AddConstraint: (state, at, command) => {
        const node = findNodeFields(command.def, 'Constraint');
        if (node?.indexname !== undefined) adoptIndex(state, at.table, node);
        else if (node !== undefined) addConstraint(state, at, node);
    },
    AT_AddIdentity: (state, at, command) => {
        const constraints = command.def === undefined ? [] : [command.def];
        addOwnedSequences(state, at.table, [{ colname: command.name ?? '', constraints }]);
    },
    AT_DropIdentity: (state, at, { name }) => {
        dropOwnedSequences(state, (owner) => owner.identity && owner.table === at.table && owner.column === name);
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
    GrantStmt: (statement, state, migration) => {
        applyFunctionGrant(statement, state, migration);
        applyGrantAll(statement, state, migration);
    },
    AlterDefaultPrivilegesStmt: (statement, state, migration) => {
        applyDefaultFunctionPrivileges(statement, state, migration);
        applyDefaultGrantAll(statement, state, migration);
    },
    CreateSeqStmt: applySequenceOwner,
    AlterSeqStmt: applySequenceOwner,
    CreatePolicyStmt: applyCreatePolicy,
    AlterPolicyStmt: applyAlterPolicy,
    RenameStmt: applyRename,
    AlterObjectSchemaStmt: applySetSchema,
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
        grantAllStatements: new Map(),
        sequences: new Map(),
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
        grantAllStatements: state.grantAllStatements,
    };
}
