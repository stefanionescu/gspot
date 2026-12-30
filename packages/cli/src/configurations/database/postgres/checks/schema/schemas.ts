import type { SqlStatement } from '#cli/types/parsers/sql.ts';
import { listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import type { SchemaState } from '#cli/types/configurations/postgres/schema.ts';
import { dropTables } from '#cli/configurations/database/postgres/checks/schema/relations.ts';
import { dropFunctions } from '#cli/configurations/database/postgres/checks/schema/routines.ts';

/**
Apply a DROP SCHEMA. PostgreSQL drops every object in each schema with it, and the default privileges of the schema.
*/
export function dropSchema(statement: SqlStatement<'DropStmt'>, state: SchemaState): void {
    const schemas = new Set(listNodeFields(statement.fields.objects, 'String').map(({ sval = '' }) => sval));
    dropTables(state, (name) => schemas.has(name.slice(0, name.indexOf('.'))));
    for (const view of state.unprotectedViews.keys())
        if (schemas.has(view.slice(0, view.indexOf('.')))) state.unprotectedViews.delete(view);
    for (const defaults of state.publicCallDefaults.values())
        for (const schema of schemas) defaults.schemas.delete(schema);
    dropFunctions(state, ({ schema }) => schemas.has(schema));
}
