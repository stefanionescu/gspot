import { remember } from '#cli/system/cache.ts';
import type { Session } from '#cli/types/tools.ts';
import { NOT_LINE_BREAK } from '#cli/config/system.ts';
import type { PlannedCheck } from '#cli/types/engine.ts';
import { countCodeLines } from '#cli/parsers/code/comments.ts';
import { findStandardBody } from '#cli/parsers/code/standard-bodies.ts';
import { getPosition, replaceRanges } from '#cli/system/text/positions.ts';
import { BLOCK_FRAME_LINE } from '#cli/config/configurations/postgres/functions.ts';
import type { Migration, FunctionBody } from '#cli/types/configurations/postgres.ts';
import { parseSqlFile, listSqlTokens, listNodeFields } from '#cli/parsers/code/sql.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';
import { parsePlpgsql, walkStatements, findFunctionBody, getFunctionLanguage } from '#cli/parsers/code/plpgsql.ts';

import {
    readParsedMigrations,
    listUnfrozenMigrations,
} from '#cli/configurations/database/postgres/checks/migrations.ts';

/**
Count the lines of a PL/pgSQL body that only open, label, or close a block, such as DECLARE, BEGIN, or END. A string or
a comment that holds such a word counts as no such line.
*/
function countFrameLines(body: string): number {
    const blank = body.replaceAll(NOT_LINE_BREAK, (character) => ' '.repeat(character.length));
    const code = replaceRanges(body, blank, listSqlTokens(body).toArray());
    return code.split('\n').filter((line) => BLOCK_FRAME_LINE.test(line.trim())).length;
}

async function listBodies(session: Session, migrations: Migration[]): Promise<FunctionBody[]> {
    const { functions } = buildDatabaseSchema(migrations, session.cache);
    const defined = functions
        .entries()
        .flatMap(([key, { definition, trigger }]) =>
            definition === undefined ? [] : [{ key, trigger, ...definition }],
        )
        .toArray();
    return Promise.all(
        defined.map(async ({ migration, statement, ...state }) => {
            const standard = findStandardBody(migration, statement);
            const body = standard ?? findFunctionBody(migration.text, statement);
            const language = getFunctionLanguage(statement);
            const text = migration.text.slice(statement.start, statement.end);
            return {
                ...state,
                migration,
                statement,
                language,
                body,
                standard,
                firstLine: getPosition(migration.text, body?.start ?? statement.start).line,
                plpgsql:
                    language === 'plpgsql' && body !== undefined ? await parsePlpgsql(text, session.cache) : undefined,
                inputs: listNodeFields(statement.fields.parameters, 'FunctionParameter')
                    .filter(({ mode }) => mode !== 'FUNC_PARAM_OUT' && mode !== 'FUNC_PARAM_TABLE')
                    .map(({ name = '' }) => name),
                codeLines:
                    body === undefined
                        ? 0
                        : (await countCodeLines(body.text, 'sql', session)) -
                          (language === 'plpgsql' ? countFrameLines(body.text) : 0),
            };
        }),
    );
}

/**
Read the final definition of each function in the migrations of the check. Without `includeFrozen`, a function whose last
CREATE sits at or before `postgres.frozen_through` is left out: changing its code takes a new migration. The code lines
of a PL/pgSQL body leave out the lines that only frame a block. An atomic body leaves out its outer frame but counts the END of a CASE.
*/
export async function readFunctionBodies(
    session: Session,
    planned: PlannedCheck,
    { includeFrozen }: { includeFrozen: boolean },
): Promise<FunctionBody[]> {
    const migrations = await readParsedMigrations(session, planned);
    const included = new Set(
        (includeFrozen ? migrations : listUnfrozenMigrations(migrations, planned)).map(({ path }) => path),
    );
    const entries = await remember(session.cache, FUNCTION_BODIES, migrations, () => listBodies(session, migrations));
    return entries.filter(({ migration }) => included.has(migration.path));
}

const FUNCTION_BODIES = Symbol('parsed function bodies');

/**
Count the statements of a function body: each statement of a `LANGUAGE sql` body, or each PL/pgSQL statement between
BEGIN and END, nested ones included. A SQL-standard body gets its count from the tree of the definition. A body in another language or
one that fails to parse has no count.
*/
export async function countBodyStatements(entry: FunctionBody, session: Session): Promise<number | undefined> {
    if (entry.standard !== undefined) return entry.standard.statements;
    if (entry.plpgsql !== undefined) return walkStatements(entry.plpgsql.body).reduce((count) => count + 1, 0);
    if (entry.language !== 'sql' || entry.body === undefined) return undefined;
    const parsed = await parseSqlFile(entry.body.text, session.cache);
    return parsed.error === undefined ? parsed.statements.length : undefined;
}
