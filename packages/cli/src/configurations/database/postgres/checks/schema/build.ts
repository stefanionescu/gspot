import type { Node } from '@pgsql/types';
import { listNodeFields } from '#cli/parsers/code/sql.ts';
import type { SqlStatement } from '#cli/types/parsers.ts';
import type { SqlStatementVisitors } from '#cli/types/configurations/shared.ts';
import { moveEntry } from '#cli/configurations/database/postgres/checks/schema/state.ts';
import { dropSchema } from '#cli/configurations/database/postgres/checks/schema/schemas.ts';
import { PUBLIC_SCHEMA, FUNCTION_KINDS, RELATION_KINDS } from '#cli/config/configurations/postgres/schema.ts';
import { qualifyNameList, qualifyRelation } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import { applyAlterPolicy, applyCreatePolicy } from '#cli/configurations/database/postgres/checks/schema/policies.ts';

import {
    adoptIndex,
    renameIndex,
    applyCreateIndex,
} from '#cli/configurations/database/postgres/checks/schema/indexes.ts';
import {
    addConstraint,
    dropConstraint,
    listConstraints,
    renameConstraint,
} from '#cli/configurations/database/postgres/checks/schema/constraints.ts';
import type {
    Schema,
    Location,
    Migration,
    TableIndex,
    SchemaState,
    StatementApplier,
    SchemaAlterations,
} from '#cli/types/configurations/postgres.ts';
import {
    addColumn,
    dropColumn,
    dropTables,
    renameColumn,
    renameRelation,
    applyViewOptions,
    applyCreateTable,
} from '#cli/configurations/database/postgres/checks/schema/relations.ts';
import {
    moveFunctions,
    applyDropFunction,
    applyAlterFunction,
    applyFunctionGrant,
    applyCreateFunction,
    applyDefaultFunctionPrivileges,
} from '#cli/configurations/database/postgres/checks/schema/functions.ts';

const ALTERATIONS: SchemaAlterations = {
    AT_EnableRowSecurity: (state, at) => state.secured.add(at.table),
    AT_DisableRowSecurity: (state, at) => state.secured.delete(at.table),
    AT_DropConstraint: dropConstraint,
    AT_AddColumn: addColumn,
    AT_DropColumn: dropColumn,
    AT_AddConstraint: (state, at, command) => {
        const constraints = listConstraints(command.def === undefined ? [] : [command.def]);
        for (const { node } of constraints) {
            if (node.indexname === undefined) addConstraint(state, at, node);
            else adoptIndex(state, at.table, node);
        }
    },
    AT_SetRelOptions: (state, at, command) => {
        applyViewOptions(
            state,
            at.table,
            command.def !== undefined && 'List' in command.def ? command.def.List.items : undefined,
        );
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
    // A DROP POLICY names the table, then the policy.
    OBJECT_POLICY: (state, _name, names) => {
        const [policy] = listNodeFields(names?.slice(-1), 'String');
        state.policies.get(qualifyNameList(names?.slice(0, -1)))?.delete(policy?.sval ?? '');
    },
    OBJECT_TABLE: (state, name) => {
        dropTables(state, (table) => table === name);
    },
    OBJECT_VIEW: (state, view) => {
        state.unprotectedViews.delete(view);
    },
    OBJECT_INDEX: (state, name) => {
        state.indexes = state.indexes.filter(
            (index) => `${index.schema === '' ? PUBLIC_SCHEMA : index.schema}.${index.name}` !== name,
        );
    },
};

const applyDrop: StatementApplier<'DropStmt'> = (statement, state) => {
    const { removeType: droppedKind = '' } = statement.fields;
    if (FUNCTION_KINDS.has(droppedKind)) applyDropFunction(statement, state);
    else if (droppedKind === 'OBJECT_SCHEMA') dropSchema(statement, state);
    for (const { items } of listNodeFields(statement.fields.objects, 'List'))
        DROP_APPLIERS[droppedKind]?.(state, qualifyNameList(items), items);
};

const applyRename: StatementApplier<'RenameStmt'> = (statement, state) => {
    const { relation = {}, newname: name = '', subname: previous = '', renameType = '' } = statement.fields;
    const relationName = qualifyRelation(relation);
    if (FUNCTION_KINDS.has(renameType)) moveFunctions(state, statement.fields);
    if (RELATION_KINDS.has(renameType)) {
        renameRelation(state, relationName, qualifyRelation({ ...relation, relname: name }));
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
            moveEntry(state.policies.get(relationName), previous, name);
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
    renameRelation(
        state,
        qualifyRelation(relation),
        qualifyRelation({ ...relation, schemaname: fields.newschema ?? '' }),
    );
};

const STATEMENT_APPLIERS: SqlStatementVisitors<void, [SchemaState, Migration]> = {
    DropStmt: applyDrop,
    CreateStmt: applyCreateTable,
    AlterTableStmt: applyAlterTable,
    ViewStmt: (statement, state, migration) => {
        applyViewOptions(state, qualifyRelation(statement.fields.view), statement.fields.options, {
            migration,
            statement,
        });
    },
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
        foreignKeys: new Map(),
        tables: new Map(),
        secured: new Set(),
        unprotectedViews: new Map(),
        policies: new Map(),
        functions: new Map(),
        columns: new Map(),
        newReplacements: [],
        publicCallDefaults: { global: true, schemas: new Set() },
    };
    for (const migration of migrations)
        for (const statement of migration.statements) {
            const apply = STATEMENT_APPLIERS[statement.kind] as StatementApplier<SqlStatement['kind']> | undefined;
            apply?.(statement, state, migration);
        }
    const foreignKeys = state.foreignKeys
        .values()
        .flatMap((keys) => keys.values())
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
        newReplacements: state.newReplacements,
    };
}
