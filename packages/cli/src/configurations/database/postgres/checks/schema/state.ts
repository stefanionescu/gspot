import type { TransactionStmt } from '@pgsql/types';
import type { SqlStatement } from '#cli/types/parsers/sql.ts';
import { TRANSACTION_ENDS, TRANSACTION_STARTS } from '#cli/config/configurations/postgres/schema.ts';

import type {
    Migration,
    SchemaState,
    RenamedDeclaration,
    MigrationStatement,
    MigrationTransaction,
} from '#cli/types/configurations/postgres/schema.ts';

// Rollback keeps its target. Release removes the target as well as every later savepoint.
function applySavepoint(
    { kind, savepoint_name: name }: TransactionStmt,
    { savepoints }: MigrationTransaction,
    changes: MigrationStatement[],
): void {
    if (name === undefined) return;
    if (kind === 'TRANS_STMT_SAVEPOINT') {
        savepoints.push({ name, start: changes.length });
        return;
    }
    const index = savepoints.findLastIndex((point) => point.name === name);
    const point = savepoints[index];
    if (point === undefined) return;
    if (kind === 'TRANS_STMT_RELEASE') savepoints.splice(index);
    if (kind !== 'TRANS_STMT_ROLLBACK_TO') {
        return;
    }

    changes.splice(point.start);
    savepoints.splice(index + 1);
}

function applyTransaction(
    fields: TransactionStmt,
    changes: MigrationStatement[],
    transaction: MigrationTransaction | undefined,
): MigrationTransaction | undefined {
    const { kind, chain } = fields;
    if (TRANSACTION_STARTS.has(kind)) return transaction ?? { start: changes.length + 1, savepoints: [] };
    if (transaction === undefined) return undefined;
    if (TRANSACTION_ENDS.has(kind)) {
        if (kind === 'TRANS_STMT_ROLLBACK') changes.splice(transaction.start);
        return chain === true ? { start: changes.length + 1, savepoints: [] } : undefined;
    }
    applySavepoint(fields, transaction, changes);
    return transaction;
}

/**
Discard rolled-back statements before replay. This also undoes changes to privileges and restores dropped declarations
without copying the schema at every savepoint. The surviving statements keep their source locations.
*/
export function listSchemaChanges(migrations: readonly Migration[]): MigrationStatement[] {
    const changes: MigrationStatement[] = [];
    let transaction: MigrationTransaction | undefined;
    for (const migration of migrations) {
        for (const statement of migration.statements) {
            if (statement.kind === 'TransactionStmt')
                transaction = applyTransaction(statement.fields, changes, transaction);
            changes.push({ migration, statement });
        }
    }
    return changes;
}

// A rename moves the entry of the declaration to its new name.
export function moveEntry<Value>(entries: Map<string, Value> | undefined, name: string, renamed: string): void {
    const value = entries?.get(name);
    if (entries === undefined || value === undefined) return;
    entries.delete(name);
    entries.set(renamed, value);
}

// A later rename must not change the name or roles that this statement assigned.
export function recordRename(
    state: SchemaState,
    { migration, statement }: MigrationStatement,
    declaration: RenamedDeclaration,
): void {
    const renames = state.renames.get(migration) ?? new Map<SqlStatement, RenamedDeclaration>();
    renames.set(statement, declaration);
    state.renames.set(migration, renames);
}
