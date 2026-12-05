import { getTable } from '#cli/settings/tables.ts';
import type { RunCache } from '#cli/types/system.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { readText, decodeUtf8 } from '#cli/system/files/reads.ts';
import { parseSqlFile, maskSqlTokens } from '#cli/parsers/code/sql.ts';
import { listPlacedQueries } from '#cli/parsers/code/placed-queries.ts';
import type { PlacedQuery, BodyStatement } from '#cli/types/parsers.ts';
import type { KeywordEdit } from '#cli/types/configurations/language.ts';
import { POSTGRES_PARSER_DIALECTS } from '#cli/config/configurations/shared.ts';
import type { CheckCode, CheckFinding, CheckSession } from '#cli/types/engine/run.ts';
import { KEYWORD_EXPLANATIONS } from '#cli/configurations/language/sql/explanations.ts';
import { parsePlpgsql, findFunctionBody, readFunctionLanguage } from '#cli/parsers/code/plpgsql.ts';

import {
    WORD,
    KEYWORD_CALL,
    SPECIAL_NAME,
    BRACKET_GAPS,
    KEYWORD_RULES,
    BUILT_IN_TYPES,
    KEYWORD_MESSAGES,
    PLPGSQL_KEYWORDS,
} from '#cli/config/configurations/sql.ts';

function buildEdit(rule: keyof typeof KEYWORD_RULES, start: number, written: string, form: string): KeywordEdit[] {
    if (written === form) return [];
    const range = { start, end: start + written.length };
    return [{ rule: KEYWORD_RULES[rule], message: KEYWORD_MESSAGES[rule], range, form }];
}

/**
List the edits of SQL text whose strings and comments are blank, at an offset of its file. A keyword that SQLFluff reads
as a function call before a bracket, such as ANY, stands in upper case with one space before the bracket, and ARRAY with
none. A PL/pgSQL name such as NEW stands in upper case or in lower case.
*/
function listCodeEdits(masked: string, offset: number): KeywordEdit[] {
    const calls = masked
        .matchAll(KEYWORD_CALL)
        .flatMap(({ index, 1: word = '', 2: gap = '' }) => [
            ...buildEdit('case', offset + index, word, word.toUpperCase()),
            ...buildEdit('bracket', offset + index + word.length, gap, BRACKET_GAPS[word.toUpperCase()] ?? ' '),
        ]);
    const names = masked
        .matchAll(SPECIAL_NAME)
        .flatMap(({ index, 0: word }) =>
            word === word.toLowerCase() ? [] : buildEdit('name', offset + index, word, word.toUpperCase()),
        );
    return [...calls, ...names];
}

/**
List the edits of the PL/pgSQL words of a body that no placed query holds: the keywords and the built-in types, which
stand in upper case. A word beside a dot is part of a name, and a word that names a variable of the function is that
variable.
*/
function listBodyEdits(body: BodyStatement, placed: readonly PlacedQuery[], names: ReadonlySet<string>): KeywordEdit[] {
    const masked = maskSqlTokens(body.text, ' ');
    return masked
        .matchAll(WORD)
        .flatMap(({ index, 0: word }) => {
            const at = body.start + index;
            const lower = word.toLowerCase();
            const isCovered = placed.some(
                ({ source, blanked }) =>
                    at >= source.start && at < source.end && !blanked.some(({ start, end }) => at >= start && at < end),
            );
            const isName = masked[index - 1] === '.' || masked[index + word.length] === '.' || names.has(lower);
            if (isCovered || isName) return [];
            if (PLPGSQL_KEYWORDS.has(lower)) return buildEdit('case', at, word, word.toUpperCase());
            return BUILT_IN_TYPES.has(lower) ? buildEdit('type', at, word, word.toUpperCase()) : [];
        })
        .toArray();
}

/**
List the edits of a SQL file: those of its statements, and those of each body of a function or of a DO block between dollar quotes. Two
edits of one place, as for a NOT that is a PL/pgSQL keyword and stands before a bracket, count once.
*/
async function listFileEdits(text: string, cache: RunCache): Promise<KeywordEdit[]> {
    const { statements } = await parseSqlFile(text, cache);
    const edits = listCodeEdits(maskSqlTokens(text, ' '), 0);
    for (const statement of statements) {
        if (statement.kind !== 'CreateFunctionStmt' && statement.kind !== 'DoStmt') continue;
        const body = findFunctionBody(text, statement);
        if (body === undefined) continue;
        edits.push(...listCodeEdits(maskSqlTokens(body.text, ' '), body.start));
        if (readFunctionLanguage(statement) !== 'plpgsql') continue;
        const parsed = await parsePlpgsql(text.slice(statement.start, statement.end), cache);
        if (parsed === undefined) continue;
        const names = new Set(parsed.names.map((name) => name.toLowerCase()));
        edits.push(...listBodyEdits(body, await listPlacedQueries(text, statement, cache), names));
    }
    return new Map(edits.map((edit) => [edit.range.start, edit])).values().toArray();
}

async function checkKeywords(session: CheckSession, planned: PlannedCheck): Promise<CheckFinding[]> {
    // The check reads the Postgres dialects, whose parser it uses.
    if (!POSTGRES_PARSER_DIALECTS.has(getTable(planned.scope.settings, 'sql').dialect)) return [];
    const findings = await Promise.all(
        planned.files.map(async ({ path }) => {
            const text = readText(session.cache, path);
            const edits = await listFileEdits(text, session.cache);
            return edits.map(({ rule, message, range }) => ({
                file: path,
                ...getPosition(text, range.start),
                rule,
                message,
                fixable: true,
            }));
        }),
    );
    return findings.flat();
}

/**
Write each edit into its file, from the last edit up so that the offsets of the edits above stay true. The fix reads
the file as it is now, because an earlier fix of the same run may have written it. An edit changes the case of a
keyword or a name, or the space before a bracket, neither of which Postgres reads.
*/
async function fixKeywords(session: CheckSession, planned: PlannedCheck): Promise<string[]> {
    if (!POSTGRES_PARSER_DIALECTS.has(getTable(planned.scope.settings, 'sql').dialect)) return [];
    const files = openFiles(session.root);
    const changed = await Promise.all(
        planned.files.map(async ({ path }) => {
            const contents = files.read(path);
            const text = contents === undefined ? undefined : decodeUtf8(contents.bytes);
            if (contents === undefined || text === undefined) return [];
            const edits = await listFileEdits(text, session.cache);
            let written = text;
            const lastFirst = edits.toSorted((one, other) => other.range.start - one.range.start);
            for (const { range, form } of lastFirst)
                written = `${written.slice(0, range.start)}${form}${written.slice(range.end)}`;
            if (written === text) return [];
            files.write(path, { bytes: Buffer.from(written), mode: contents.mode });
            return [path];
        }),
    );
    return changed.flat();
}

export const SQL_KEYWORD_CHECKS: Readonly<Record<string, CheckCode>> = {
    'sql/keywords': { check: checkKeywords, fix: fixKeywords, explanations: KEYWORD_EXPLANATIONS },
};
