import type { Session } from '#cli/types/tools.ts';
import type { PlannedCheck } from '#cli/types/engine.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import { countCodeLines } from '#cli/parsers/code/comments.ts';
import { parseSqlFile, listNodeFields } from '#cli/parsers/code/sql.ts';
import type { FunctionBody } from '#cli/types/configurations/postgres.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';
import { parsePlpgsql, walkStatements, findFunctionBody, getFunctionLanguage } from '#cli/parsers/code/plpgsql.ts';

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
        .flatMap(({ name, definition }) =>
            definition === undefined || !included.has(definition.migration.path) ? [] : [{ name, ...definition }],
        )
        .toArray();
    return Promise.all(
        defined.map(async ({ migration, statement, ...state }) => {
            const body = findFunctionBody(migration.text, statement);
            const language = getFunctionLanguage(statement);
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

/**
Count the statements of a function body: each statement of a `LANGUAGE sql` body, or each PL/pgSQL statement between
BEGIN and END, nested ones included. A body in another language, outside dollar quotes, or that does not parse has no
count.
*/
export async function countBodyStatements(entry: FunctionBody, session: Session): Promise<number | undefined> {
    if (entry.plpgsql !== undefined) return walkStatements(entry.plpgsql.body).reduce((count) => count + 1, 0);
    if (entry.language !== 'sql' || entry.body === undefined) return undefined;
    const parsed = await parseSqlFile(entry.body.text, session.cache);
    return parsed.error === undefined ? parsed.statements.length : undefined;
}
