import { listNodeFields } from '#cli/parsers/code/sql.ts';
import type { SqlStatement } from '#cli/types/parsers.ts';
import type { SchemaState } from '#cli/types/configurations/database.ts';
import { splitName } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import { dropFunctions } from '#cli/configurations/database/postgres/checks/schema/functions.ts';
import { dropView, dropTables } from '#cli/configurations/database/postgres/checks/schema/relations.ts';

/**
Apply a DROP SCHEMA. Postgres drops every object in each schema with it, and the default privileges of the schema.
*/
export function dropSchema(statement: SqlStatement<'DropStmt'>, state: SchemaState): void {
    const schemas = new Set(listNodeFields(statement.fields.objects, 'String').map(({ sval = '' }) => sval));
    const isInSchemas = (name: string) => schemas.has(splitName(name)[0]);
    dropTables(state, isInSchemas);
    for (const view of state.unprotectedViews.keys()) if (isInSchemas(view)) dropView(state, view);
    for (const schema of schemas) state.publicCallDefaults.schemas.delete(schema);
    dropFunctions(state, ({ schema }) => schemas.has(schema));
}
