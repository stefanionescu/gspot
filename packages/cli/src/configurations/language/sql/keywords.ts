import { CheckStop } from '#cli/system/errors.ts';
import { getTable } from '#cli/settings/tables.ts';
import type { RunCache } from '#cli/types/system.ts';
import { fixSourceFiles } from '#cli/engine/run/fixes.ts';
import { readTrackedText } from '#cli/system/files/reads.ts';
import type { LayoutEdit } from '#cli/types/configurations/shared.ts';
import { parseSqlFile, listSqlTokens } from '#cli/parsers/code/sql.ts';
import { listPlacedQueries } from '#cli/parsers/code/placed-queries.ts';
import type { PlacedQuery, BodyStatement } from '#cli/types/parsers.ts';
import type { CheckFinding, CheckSession, PlannedCheck } from '#cli/types/engine.ts';
import { applyEdits, getPosition, replaceRanges } from '#cli/system/text/positions.ts';
import { SQL_WORD, POSTGRES_PARSER_DIALECTS } from '#cli/config/configurations/shared.ts';
import { parsePlpgsql, findFunctionBody, getFunctionLanguage } from '#cli/parsers/code/plpgsql.ts';

import {
    KEYWORD_CALL,
    SPECIAL_NAME,
    BRACKET_GAPS,
    KEYWORD_RULES,
    BUILT_IN_TYPES,
    KEYWORD_MESSAGES,
    PLPGSQL_KEYWORDS,
    KEYWORD_DIALECT_NOTE,
} from '#cli/config/configurations/sql.ts';

function buildEdit(rule: keyof typeof KEYWORD_RULES, start: number, written: string, form: string): LayoutEdit[] {
    if (written === form) return [];
    const range = { start, end: start + written.length };
    return [{ rule: KEYWORD_RULES[rule], message: KEYWORD_MESSAGES[rule], range, form }];
}

/**
List the edits of SQL text whose strings and comments are blank, at an offset of its file. A keyword that SQLFluff reads
as a function call before a bracket, such as ANY, stands in upper case with one space before the bracket, and ARRAY with
none. A PL/pgSQL name such as NEW stands in upper case or in lower case.
*/
function listCodeEdits(masked: string, offset: number): LayoutEdit[] {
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
function listBodyEdits(body: BodyStatement, placed: readonly PlacedQuery[], names: ReadonlySet<string>): LayoutEdit[] {
    const masked = replaceRanges(body.text, ' '.repeat(body.text.length), listSqlTokens(body.text).toArray());
    return masked
        .matchAll(SQL_WORD)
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

export async function checkKeywords(session: CheckSession, planned: PlannedCheck): Promise<CheckFinding[]> {
    // The check reads the Postgres dialects, whose parser it uses.
    if (!POSTGRES_PARSER_DIALECTS.has(getTable(planned.scope.settings, 'sql').dialect))
        throw new CheckStop('skipped', KEYWORD_DIALECT_NOTE);
    const findings = await Promise.all(
        planned.files.map(async ({ path }) => {
            const text = readTrackedText(session.cache, path);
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

export async function fixKeywords(session: CheckSession, planned: PlannedCheck): Promise<string[]> {
    if (!POSTGRES_PARSER_DIALECTS.has(getTable(planned.scope.settings, 'sql').dialect)) return [];
    return fixSourceFiles(session, planned.files, async (_, text) =>
        applyEdits(text, await listFileEdits(text, session.cache)),
    );
}

/**
List the edits of a SQL file: those of its statements, and those of each body of a function or of a DO block between dollar quotes. Two
edits of one place, as for a NOT that is a PL/pgSQL keyword and stands before a bracket, count once.
*/
export async function listFileEdits(text: string, cache: RunCache): Promise<LayoutEdit[]> {
    const { statements } = await parseSqlFile(text, cache);
    const edits = listCodeEdits(replaceRanges(text, ' '.repeat(text.length), listSqlTokens(text).toArray()), 0);
    for (const statement of statements) {
        if (statement.kind !== 'CreateFunctionStmt' && statement.kind !== 'DoStmt') continue;
        const body = findFunctionBody(text, statement);
        if (body === undefined) continue;
        const maskedBody = replaceRanges(body.text, ' '.repeat(body.text.length), listSqlTokens(body.text).toArray());
        edits.push(...listCodeEdits(maskedBody, body.start));
        if (getFunctionLanguage(statement) !== 'plpgsql') continue;
        const parsed = await parsePlpgsql(text.slice(statement.start, statement.end), cache);
        if (parsed === undefined) continue;
        const names = new Set(parsed.names.map((name) => name.toLowerCase()));
        edits.push(...listBodyEdits(body, await listPlacedQueries(text, statement, body, cache), names));
    }
    // A comment may occupy the apparent gap between a keyword and the opening bracket in the masked text.
    const kept = edits.filter(
        ({ rule, range }) => rule !== KEYWORD_RULES.bracket || text.slice(range.start, range.end).trim() === '',
    );
    return new Map(kept.map((edit) => [edit.range.start, edit])).values().toArray();
}
