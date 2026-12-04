import { listNodeFields } from '#cli/parsers/code/sql.ts';
import type { SqlStatement } from '#cli/types/parsers.ts';
import type { SchemaState } from '#cli/types/configurations/database.ts';
import { removeTable } from '#cli/configurations/database/postgres/checks/schema/relations.ts';
import { dropSchemaGrants } from '#cli/configurations/database/postgres/checks/schema/grants.ts';

/**
Apply a DROP SCHEMA. Postgres drops the tables, the functions, and the grants in each schema with it.
*/
export function dropSchema(statement: SqlStatement<'DropStmt'>, state: SchemaState): void {
    const prefixes = listNodeFields(statement.fields.objects, 'String').map(({ sval = '' }) => `${sval}.`);
    const isInSchemas = (name: string) => prefixes.some((prefix) => name.startsWith(prefix));
    const tables = [...state.tables.keys(), ...state.policies.keys()].filter((table) => isInSchemas(table));
    for (const table of tables) removeTable(state, table);
    for (const [key, { name }] of state.functions) if (isInSchemas(name)) state.functions.delete(key);
    dropSchemaGrants(state, prefixes);
}
