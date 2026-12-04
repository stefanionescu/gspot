import type { Session } from '#cli/types/tools.ts';
import { listNodeFields } from '#cli/parsers/code/sql.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { countCodeLines } from '#cli/parsers/code/comments.ts';
import type { FunctionBody } from '#cli/types/configurations/database.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';
import { parsePlpgsql, findFunctionBody, readFunctionLanguage } from '#cli/parsers/code/plpgsql.ts';

import {
    readParsedMigrations,
    listUnfrozenMigrations,
} from '#cli/configurations/database/postgres/checks/migrations.ts';

/**
Read the final definition of each function in the migrations of the check. Without `frozen`, a function whose last
CREATE sits at or before `postgres.frozen_through` is left out: changing its code takes a new migration.
*/
export async function readFunctionBodies(
    session: Session,
    planned: PlannedCheck,
    { frozen }: { frozen: boolean },
): Promise<FunctionBody[]> {
    const migrations = await readParsedMigrations(session, planned);
    const included = new Set(
        (frozen ? migrations : listUnfrozenMigrations(migrations, planned)).map(({ path }) => path),
    );
    const { functions } = buildDatabaseSchema(migrations);
    const defined = functions
        .values()
        .flatMap(({ name, trigger, grants, definition }) =>
            definition === undefined || !included.has(definition.migration.path)
                ? []
                : [{ name, trigger, grants, ...definition }],
        )
        .toArray();
    return Promise.all(
        defined.map(async ({ migration, statement, ...state }) => {
            const body = findFunctionBody(migration.text, statement);
            const language = readFunctionLanguage(statement);
            const text = migration.text.slice(statement.start, statement.end);
            return {
                ...state,
                migration,
                statement,
                language,
                body,
                firstLine: getPosition(migration.text, body?.start ?? statement.start).line,
                plpgsql:
                    language === 'plpgsql' && body !== undefined ? await parsePlpgsql(text, session.cache) : undefined,
                inputs: listNodeFields(statement.fields.parameters, 'FunctionParameter')
                    .filter(({ mode }) => mode !== 'FUNC_PARAM_OUT' && mode !== 'FUNC_PARAM_TABLE')
                    .map(({ name = '' }) => name),
                codeLines: body === undefined ? 0 : await countCodeLines(body.text, 'sql', session),
            };
        }),
    );
}
