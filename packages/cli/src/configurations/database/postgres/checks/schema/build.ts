import type { SqlStatement } from '#cli/types/parsers.ts';
import { findNodeFields, listNodeFields } from '#cli/parsers/code/sql.ts';
import type { SqlStatementVisitors } from '#cli/types/configurations/shared.ts';
import { qualifyName } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import { dropSchema } from '#cli/configurations/database/postgres/checks/schema/schemas.ts';
import { dropForeignKeys } from '#cli/configurations/database/postgres/checks/schema/foreign-keys.ts';

import {
    TYPE_KINDS,
    FUNCTION_KINDS,
    RELATION_KINDS,
    SCHEMA_NAME_INDEX,
} from '#cli/config/configurations/postgres/schema.ts';
import {
    applyGrantAll,
    dropTypeGrants,
    applyDefaultGrantAll,
} from '#cli/configurations/database/postgres/checks/schema/grants.ts';
import {
    addConstraint,
    dropConstraint,
    renameConstraint,
} from '#cli/configurations/database/postgres/checks/schema/constraints.ts';
import {
    adoptIndex,
    dropIndexes,
    renameIndex,
    applyCreateIndex,
} from '#cli/configurations/database/postgres/checks/schema/indexes.ts';
import {
    dropPolicy,
    renamePolicy,
    applyAlterPolicy,
    applyCreatePolicy,
} from '#cli/configurations/database/postgres/checks/schema/policies.ts';
import {
    addOwnedSequences,
    renameOwnerColumn,
    applySequenceOwner,
    dropOwnedSequences,
} from '#cli/configurations/database/postgres/checks/schema/sequences.ts';
import type {
    Schema,
    Location,
    Migration,
    TableIndex,
    SchemaState,
    StatementApplier,
    SchemaAlterations,
} from '#cli/types/configurations/database.ts';
import {
    dropFunctions,
    moveFunctions,
    applyAlterFunction,
    applyFunctionGrant,
    applyCreateFunction,
    applyDefaultFunctionPrivileges,
} from '#cli/configurations/database/postgres/checks/schema/functions.ts';
import {
    addColumn,
    dropColumn,
    removeTable,
    renameTable,
    renameColumn,
    applyCreateView,
    applyViewOptions,
    applyCreateTable,
    dropRelationGrants,
    moveOwnedSequences,
} from '#cli/configurations/database/postgres/checks/schema/relations.ts';

const ALTERATIONS: SchemaAlterations = {
    AT_EnableRowSecurity: (state, at) => state.secured.add(at.table),
    AT_DisableRowSecurity: (state, at) => state.secured.delete(at.table),
    AT_DropConstraint: dropConstraint,
    AT_AddColumn: addColumn,
    AT_DropColumn: dropColumn,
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

const DROP_APPLIERS: Partial<
    Record<string, (state: SchemaState, name: string, names: string[], options: { isCascading: boolean }) => void>
> = {
    OBJECT_POLICY: dropPolicy,
    OBJECT_TABLE: (state, name, _names, { isCascading }) => {
        removeTable(state, name);
        if (isCascading) dropForeignKeys(state, (key) => key.referencedTable === name);
    },
    OBJECT_VIEW: (state, name) => {
        state.unprotectedViews.delete(name);
        dropRelationGrants(state, name);
    },
    OBJECT_MATVIEW: dropRelationGrants,
    OBJECT_SEQUENCE: dropRelationGrants,
    OBJECT_FOREIGN_TABLE: dropRelationGrants,
    OBJECT_INDEX: (state, name, _names, options) => {
        dropIndexes(state, (index) => qualifyName(index.schema, index.name) === name, options);
    },
};

const applyDrop: StatementApplier<'DropStmt'> = (statement, state) => {
    const { removeType: droppedKind = '', behavior } = statement.fields;
    if (FUNCTION_KINDS.has(droppedKind)) dropFunctions(statement, state);
    else if (droppedKind === 'OBJECT_SCHEMA') dropSchema(statement, state);
    else if (TYPE_KINDS.has(droppedKind)) dropTypeGrants(statement, state);
    for (const nodeField of listNodeFields(statement.fields.objects, 'List')) {
        const names = listNodeFields(nodeField.items, 'String').map((stringNode) => stringNode.sval ?? '');
        const name = qualifyName(names.at(SCHEMA_NAME_INDEX), names.at(-1));
        DROP_APPLIERS[droppedKind]?.(state, name, names, { isCascading: behavior === 'DROP_CASCADE' });
    }
};

const applyRename: StatementApplier<'RenameStmt'> = (statement, state) => {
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
const applySetSchema: StatementApplier<'AlterObjectSchemaStmt'> = ({ fields }, state) => {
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

const STATEMENT_APPLIERS: SqlStatementVisitors<void, [SchemaState, Migration]> = {
    DropStmt: applyDrop,
    CreateStmt: applyCreateTable,
    AlterTableStmt: applyAlterTable,
    ViewStmt: applyCreateView,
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
