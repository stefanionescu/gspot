import { listNodeFields } from '#cli/parsers/code/sql.ts';
import type { SqlStatement } from '#cli/types/parsers.ts';
import type { SchemaState } from '#cli/types/configurations/database.ts';
import { splitName } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import { dropFunctions } from '#cli/configurations/database/postgres/checks/schema/functions.ts';
import { dropView, removeTable } from '#cli/configurations/database/postgres/checks/schema/relations.ts';

/**
Apply a DROP SCHEMA. Postgres drops the tables, the views, and the functions in each schema with it.
*/
export function dropSchema(statement: SqlStatement<'DropStmt'>, state: SchemaState): void {
    const schemas = new Set(listNodeFields(statement.fields.objects, 'String').map(({ sval = '' }) => sval));
    const isInSchemas = (name: string) => schemas.has(splitName(name)[0]);
    const tables = [...state.tables.keys(), ...state.policies.keys()].filter((table) => isInSchemas(table));
    for (const table of tables) removeTable(state, table);
    for (const view of state.unprotectedViews.keys()) if (isInSchemas(view)) dropView(state, view);
    dropFunctions(state, ({ schema }) => schemas.has(schema));
}
