import type { Node } from '@pgsql/types';
import type { SqlStatement } from '#cli/types/parsers.ts';
import { findNodeFields, listNodeFields } from '#cli/parsers/code/sql.ts';
import type { SqlStatementVisitors } from '#cli/types/configurations/shared.ts';
import { dropSchema } from '#cli/configurations/database/postgres/checks/schema/schemas.ts';
import { FUNCTION_KINDS, RELATION_KINDS } from '#cli/config/configurations/postgres/schema.ts';
import { dropForeignKeys } from '#cli/configurations/database/postgres/checks/schema/foreign-keys.ts';

import {
    qualifyName,
    qualifyNameList,
    qualifyRelation,
} from '#cli/configurations/database/postgres/checks/schema/names.ts';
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
    AT_SetRelOptions: (state, at, command) => {
        applyViewOptions(state, at.table, findNodeFields(command.def, 'List')?.items);
    },
};

const applyAlterTable: StatementApplier<'AlterTableStmt'> = (statement, state, migration) => {
    const at: Location = {
        migration,
        statement,
        table: qualifyRelation(statement.fields.relation),
    };
    for (const command of listNodeFields(statement.fields.cmds, 'AlterTableCmd'))
        if (command.subtype !== undefined) ALTERATIONS[command.subtype]?.(state, at, command);
};

const DROP_APPLIERS: Partial<Record<string, (state: SchemaState, name: string, names: Node[] | undefined) => void>> = {
    OBJECT_POLICY: dropPolicy,
    OBJECT_TABLE: (state, name) => {
        removeTable(state, name);
        // Postgres drops a table that a foreign key references only with CASCADE, which drops that foreign key.
        dropForeignKeys(state, (key) => key.referencedTable === name);
    },
    OBJECT_VIEW: (state, name) => state.unprotectedViews.delete(name),
    OBJECT_INDEX: (state, name) => {
        dropIndexes(state, (index) => qualifyName(index.schema, index.name) === name);
    },
};

const applyDrop: StatementApplier<'DropStmt'> = (statement, state) => {
    const { removeType: droppedKind = '' } = statement.fields;
    if (FUNCTION_KINDS.has(droppedKind)) dropFunctions(statement, state);
    else if (droppedKind === 'OBJECT_SCHEMA') dropSchema(statement, state);
    for (const { items } of listNodeFields(statement.fields.objects, 'List'))
        DROP_APPLIERS[droppedKind]?.(state, qualifyNameList(items), items);
};

const applyRename: StatementApplier<'RenameStmt'> = (statement, state) => {
    const { relation = {}, newname: name = '', subname: previous = '', renameType = '' } = statement.fields;
    const relationName = qualifyRelation(relation);
    if (FUNCTION_KINDS.has(renameType)) moveFunctions(state, statement.fields);
    if (RELATION_KINDS.has(renameType)) {
        renameTable(state, relationName, qualifyName(relation.schemaname, name));
        return;
    }
    switch (renameType) {
        case 'OBJECT_INDEX': {
            renameIndex(state, relationName, name);
            break;
        }
        case 'OBJECT_TABCONSTRAINT': {
            renameConstraint(state, relationName, previous, name);
            break;
        }
        case 'OBJECT_COLUMN': {
            renameColumn(state, relationName, previous, name);
            break;
        }
        case 'OBJECT_POLICY': {
            renamePolicy(state, relationName, previous, name);
            break;
        }
        default: {
            break;
        }
    }
};

/**
Apply an ALTER ... SET SCHEMA of a relation or a function.
*/
const applySetSchema: StatementApplier<'AlterObjectSchemaStmt'> = ({ fields }, state) => {
    const { objectType = '', relation } = fields;
    if (FUNCTION_KINDS.has(objectType)) moveFunctions(state, fields);
    if (!RELATION_KINDS.has(objectType)) return;
    renameTable(state, qualifyRelation(relation), qualifyName(fields.newschema, relation?.relname));
};

const STATEMENT_APPLIERS: SqlStatementVisitors<void, [SchemaState, Migration]> = {
    DropStmt: applyDrop,
    CreateStmt: applyCreateTable,
    AlterTableStmt: applyAlterTable,
    ViewStmt: applyCreateView,
    CreateFunctionStmt: applyCreateFunction,
    AlterFunctionStmt: applyAlterFunction,
    GrantStmt: applyFunctionGrant,
    AlterDefaultPrivilegesStmt: applyDefaultFunctionPrivileges,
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
    };
    for (const migration of migrations)
        for (const statement of migration.statements) {
            const apply = STATEMENT_APPLIERS[statement.kind] as StatementApplier<SqlStatement['kind']> | undefined;
            apply?.(statement, state, migration);
        }
    const foreignKeys = state.constraints
        .values()
        .flatMap((constraints) => constraints.values())
        .toArray();
    const indexed = new Map<string, TableIndex[]>();
    for (const index of state.indexes) {
        const indexes = indexed.get(index.table) ?? [];
        indexes.push({ columns: index.columns, unique: index.unique });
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
