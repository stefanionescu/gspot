import type { SqlStatement } from '#cli/types/parsers.ts';
import { replaceRanges } from '#cli/system/text/positions.ts';
import type { LayoutEdit } from '#cli/types/configurations/shared.ts';
import type { Migration, FunctionHeader } from '#cli/types/configurations/postgres.ts';
import { MASK_FILLER, COMMENT_TOKENS } from '#cli/config/configurations/postgres/layout.ts';
import { buildClauseLine } from '#cli/configurations/database/postgres/checks/layout/clause-lines.ts';
import { walkSqlNodes, listSqlTokens, listNodeFields, listTextOffsets } from '#cli/parsers/code/sql.ts';

import {
    maskNestedText,
    listTopParentheses,
    collapseOutsideBrackets,
} from '#cli/configurations/database/postgres/checks/layout/masked-text.ts';
import {
    SECURITY_INVOKER,
    FUNCTION_CLAUSE_ORDER,
    FUNCTION_OPENING_WORD,
    STATEMENT_LAYOUT_RULES,
    FUNCTION_LAYOUT_MESSAGE,
} from '#cli/config/configurations/postgres/statement-layout.ts';

/**
Parse the header of a function or a procedure. Each clause starts where the parse tree says: an option at its location,
and RETURNS at the last top word RETURNS before the return type. The SQL-standard body starts at the last top word that
opens it before the first location in its tree, and a clause ends where the next one starts. A statement of another
kind has no header.
*/
export function parseFunctionHeader(migration: Migration, statement: SqlStatement): FunctionHeader | undefined {
    if (statement.kind !== 'CreateFunctionStmt') return undefined;
    const { returnType, options, sql_body: sqlBody } = statement.fields;
    const source = migration.text.slice(statement.start, statement.end);
    const top = maskNestedText(source);
    const bodyLocations = walkSqlNodes(sqlBody).flatMap(([, node]) =>
        typeof node['location'] === 'number' && node['location'] >= 0 ? [node['location']] : [],
    );
    const anchors = [
        ...(returnType?.location === undefined
            ? []
            : [{ name: 'returns', location: returnType.location, opener: 'RETURNS' }]),
        ...listNodeFields(options, 'DefElem').flatMap(({ defname = '', location }) =>
            location === undefined ? [] : [{ name: defname, location, opener: undefined }],
        ),
        ...(sqlBody === undefined
            ? []
            : [
                  {
                      name: 'body',
                      // An empty BEGIN ATOMIC holds no location, so the search for its BEGIN starts at the end.
                      location: Math.min(...bodyLocations),
                      // A statement inside BEGIN ATOMIC can start with RETURN, so the kind of the body picks the word.
                      opener: 'List' in sqlBody ? 'BEGIN' : 'RETURN',
                  },
              ]),
    ];
    // The parse tree counts the bytes of the parsed source, which blanks the psql syntax.
    const offsets = listTextOffsets(
        migration.source,
        anchors.map(({ location }) => location),
    );
    const starts = anchors
        .map(({ name, opener }, index) => {
            const at = Math.min(offsets[index] ?? statement.end, statement.end) - statement.start;
            const words = top.slice(0, at).matchAll(FUNCTION_OPENING_WORD).toArray();
            return { name, start: words.findLast(([word]) => word.toUpperCase() === opener)?.index ?? at };
        })
        .toSorted((left, right) => left.start - right.start);
    const standardBody = starts.find(({ name }) => name === 'body')?.start ?? source.length;
    const clauses = starts
        .filter(({ name }) => name !== 'body')
        .map(({ name, start }, index, ordered) => ({ name, start, end: ordered[index + 1]?.start ?? standardBody }));
    // A comment between AS and its string stays in the text, as the fix cannot tell which clause it belongs to.
    const strings = listSqlTokens(source.slice(0, standardBody)).filter(
        ({ kind, start }) =>
            !COMMENT_TOKENS.has(kind) &&
            clauses.some((clause) => clause.name === 'as' && start >= clause.start && start < clause.end),
    );
    // The fix keeps the text inside brackets as written, such as the parameters and the columns of RETURNS TABLE.
    const bracketed = listTopParentheses(top.slice(0, standardBody)).map(([open, close]) => ({
        start: open + 1,
        end: close,
    }));
    const ranges = [...bracketed, ...strings, { start: standardBody, end: source.length }].toSorted(
        (left, right) => left.start - right.start,
    );
    return {
        masked: replaceRanges(source, MASK_FILLER.repeat(source.length), ranges),
        close: top.indexOf(')'),
        clauses,
        standardBody,
    };
}

/**
List the edit that lays out the header of a function or a procedure. The first line runs through the parameters as
written, each clause follows on its own line in the order of FUNCTION_CLAUSE_ORDER, and the SQL-standard body comes last
as written. A header without SECURITY gains SECURITY INVOKER. A header that holds a comment, or a string that spans
lines, outside its brackets and its body keeps its layout.
*/
export function listFunctionHeaderEdits(migration: Migration, statement: SqlStatement): LayoutEdit[] {
    const { text } = migration;
    const source = text.slice(statement.start, statement.end);
    const header = parseFunctionHeader(migration, statement);
    if (
        header === undefined ||
        listSqlTokens(header.masked).some(
            ({ kind, start, end }) => COMMENT_TOKENS.has(kind) || header.masked.slice(start, end).includes('\n'),
        )
    )
        return [];
    const lineBeforeStatement = text.slice(text.lastIndexOf('\n', statement.start - 1) + 1, statement.start);
    const indent = lineBeforeStatement.slice(0, lineBeforeStatement.length - lineBeforeStatement.trimStart().length);
    const lines = header.clauses.map(({ name, start, end }) => ({
        name,
        // AS skips the indent move of buildClauseLine, which changes each line of a body string that spans lines.
        line:
            name === 'as'
                ? collapseOutsideBrackets(source.slice(start, end).trim())
                : buildClauseLine(text, { start: statement.start + start, end: statement.start + end }, indent),
    }));
    const secured = lines.some(({ name }) => name === 'security')
        ? lines
        : [...lines, { name: 'security', line: SECURITY_INVOKER }];
    const ordered = secured.toSorted(
        (left, right) => FUNCTION_CLAUSE_ORDER.indexOf(left.name) - FUNCTION_CLAUSE_ORDER.indexOf(right.name),
    );
    const first = buildClauseLine(text, { start: statement.start, end: statement.start + header.close + 1 }, indent);
    const form = [first, ...ordered.map(({ line }) => line), source.slice(header.standardBody).trim()]
        .filter((line) => line !== '')
        .join(`\n${indent}`);
    const written = source.trimEnd();
    if (form === written) return [];
    return [
        {
            rule: STATEMENT_LAYOUT_RULES.function,
            message: FUNCTION_LAYOUT_MESSAGE,
            range: { start: statement.start, end: statement.start + written.length },
            form,
        },
    ];
}
