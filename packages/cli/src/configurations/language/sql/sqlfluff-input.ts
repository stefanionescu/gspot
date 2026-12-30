import { findValueAt } from '#cli/system/tables.ts';
import type { Finding } from '#cli/types/engine.ts';
import type { RunCache } from '#cli/types/system.ts';
import { listInputNames } from '#cli/parsers/code/sql/bodies.ts';
import { listPostgresTokens } from '#cli/parsers/code/sql/tokens.ts';
import { listSqlReferences } from '#cli/parsers/code/sql/references.ts';
import { getPosition, listLineStarts } from '#cli/system/text/positions.ts';
import { parseSqlFile, walkSqlNodes } from '#cli/parsers/code/sql/statements.ts';
import { buildSqlfluffSource } from '#cli/configurations/language/sql/misreads.ts';
import type { SqlFile, LintQuery, PostgresToken } from '#cli/types/parsers/sql.ts';

import {
    SQL_LINE_BREAK,
    SAVEPOINT_WORDS,
    SAVEPOINT_KINDS,
    QUALIFIED_OPERATOR,
} from '#cli/config/configurations/sql.ts';
import type {
    SqlRegion,
    LimitClause,
    PostgresRange,
    SqlfluffInput,
    SqlfluffSource,
    SqlReplacement,
} from '#cli/types/configurations/language.ts';

/**
The parser folds unquoted identifiers in both declarations and expressions. A qualified reference to a
column with the same name as an input still names the column.
*/
function listReferences(
    body: unknown,
    names: ReadonlySet<string>,
    { tokens, positions, source, at }: SqlRegion,
): PostgresRange[] {
    const references = listSqlReferences(body, names);
    return references
        .entries()
        .flatMap(([location, kind]): PostgresRange[] => {
            const index = positions.get(location);
            if (index === undefined) return [];
            const word = tokens[kind === 'collation' ? index + 1 : index];
            if (word === undefined) return [];
            const start = at + word.start;
            if (kind === 'qualifier') source.qualifiers.add(start);
            else if (kind !== 'row') source.nonColumns.add(start);
            if (kind === 'parameter' || kind === 'row') return [{ start, end: at + word.end, kind }];
            return [];
        })
        .toArray();
}

// PostgreSQL spells a qualified operator as OPERATOR (schema.symbol).
function findOperatorEnd(tokens: PostgresToken[], index: number): number | undefined {
    let end: number | undefined;
    for (const [offset, field] of QUALIFIED_OPERATOR.entries()) {
        const word = tokens[index + 1 + offset];
        if (word === undefined) return undefined;
        const isMatch = typeof field === 'string' ? word.text === field : field.test(word.text);
        if (!isMatch) return undefined;
        end = word.end;
    }
    return end;
}

function listOperatorRanges({ tokens, at }: SqlRegion): PostgresRange[] {
    return tokens.flatMap((token, index) => {
        if (token.text.toUpperCase() !== 'OPERATOR') return [];
        const end = findOperatorEnd(tokens, index);
        return end === undefined ? [] : [{ start: at + token.start, end: at + end, kind: 'operator' }];
    });
}

function* listSavepointCommands(tokens: PostgresToken[]) {
    let start = 0;
    for (const [index, token] of tokens.entries()) {
        if (token.text !== ';' && index !== tokens.length - 1) continue;
        const first = tokens[start];
        const last = tokens[token.text === ';' ? index - 1 : index];
        start = index + 1;
        if (first === undefined || last === undefined) continue;
        if (SAVEPOINT_WORDS.has(first.text.toUpperCase())) yield { start: first.start, end: last.end };
    }
}

// A syntax error in a later statement must not hide a valid savepoint.
async function listSavepoints(text: string, { tokens, at }: SqlRegion, cache: RunCache) {
    const ranges: PostgresRange[] = [];
    for (const { start, end } of listSavepointCommands(tokens)) {
        const { statements } = await parseSqlFile(text.slice(start, end), cache);
        const [statement] = statements;
        if (statement?.kind === 'TransactionStmt' && SAVEPOINT_KINDS.has(statement.fields.kind ?? ''))
            ranges.push({ start: at + start, end: at + end, kind: 'savepoint' });
    }
    return ranges;
}

function findLimitClause(node: unknown, word: string, { tokens, positions }: SqlRegion): LimitClause | undefined {
    const location = findValueAt(node, ['A_Const', 'location']) ?? findValueAt(node, ['ParamRef', 'location']);
    if (typeof location !== 'number') return undefined;
    const index = positions.get(location);
    if (index === undefined) return undefined;
    let before = index - 1;
    while (tokens[before]?.text === '(') before -= 1;
    const keyword = tokens[before];
    return keyword?.text.toUpperCase() === word ? { keyword, index } : undefined;
}

// SQLFluff's PostgreSQL grammar omits ROW[S] and requires LIMIT before OFFSET.
function markOffsetSyntax(
    { at, source, tokens }: SqlRegion,
    offset: LimitClause,
    limit: LimitClause | undefined,
): void {
    let next = offset.index + 1;
    while (tokens[next]?.text === ')') next += 1;
    const suffix = tokens[next];
    if (suffix !== undefined && ['ROWS', 'ROW'].includes(suffix.text.toUpperCase()))
        source.syntax.add(at + suffix.start);
    if (limit === undefined || limit.keyword.start <= offset.keyword.start) {
        return;
    }

    source.syntax.add(at + limit.keyword.start);
    source.syntax.add(at + offset.keyword.start);
}

// The tree represents LIMIT ALL as a null constant and integer zero as an empty ival.
function isUnbounded(count: unknown, offset: unknown): boolean {
    if (count !== undefined && findValueAt(count, ['A_Const', 'isnull']) !== true) return false;
    if (offset === undefined) return true;
    const integer = findValueAt(offset, ['A_Const', 'ival']);
    return integer !== undefined && (findValueAt(integer, ['ival']) ?? 0) === 0;
}

function markOffsets(parsed: SqlFile, region: SqlRegion) {
    const { at, source } = region;
    for (const [, node] of walkSqlNodes(parsed.statements)) {
        const { limitCount, limitOffset } = node;
        if (limitCount === undefined && limitOffset === undefined) continue;
        const offset = findLimitClause(limitOffset, 'OFFSET', region);
        const limit = findLimitClause(limitCount, 'LIMIT', region);
        if (offset !== undefined) markOffsetSyntax(region, offset, limit);
        if (!isUnbounded(limitCount, limitOffset)) continue;
        if (offset !== undefined) source.planning.add(at + offset.keyword.start);
        if (limit !== undefined) source.planning.add(at + limit.keyword.start);
    }
}

async function listPostgresRanges(
    text: string,
    cache: RunCache,
    source: SqlfluffSource,
    body?: { at: number; names: ReadonlySet<string> },
): Promise<PostgresRange[]> {
    const parsed = await parseSqlFile(text, cache);
    const tokens = listPostgresTokens(parsed.source);
    const positions = new Map(tokens.map(({ location }, index) => [location, index]));
    const region = { at: body?.at ?? 0, tokens, positions, source };
    markOffsets(parsed, region);
    const ranges = listOperatorRanges(region);
    ranges.push(...(await listSavepoints(text, region, cache)));
    if (body !== undefined) ranges.push(...listReferences(parsed.statements, body.names, region));
    for (const statement of parsed.statements)
        if (statement.kind === 'CreateFunctionStmt')
            ranges.push(...listReferences(statement.fields.sql_body, listInputNames(statement), region));
    return ranges;
}

function buildWord(kind: PostgresRange['kind'], word: string, slot: string): string {
    const breaks = slot === '' ? (word.match(SQL_LINE_BREAK) ?? []).join('') : '';
    const width = [...word].length - breaks.length;
    if (kind === 'savepoint') {
        if (breaks !== '') return `SELECT '${'0'.repeat(Math.max(0, width - "SELECT ''".length))}${breaks}'`;
        return `SELECT ${slot.padStart(width - 'SELECT '.length, '0')}`;
    }
    if (kind === 'operator') return `OPERATOR (${breaks}g${slot.padStart(width - 'OPERATOR (g.=)'.length, '0')}.=)`;
    return `$${slot.padStart(width - 1, '0')}`;
}

function buildFixWord(kind: PostgresRange['kind'], word: string, text: string, forms: Set<string>): string {
    let slot = String(forms.size + 1);
    let form = buildWord(kind, word, slot);
    while (text.includes(form) || forms.has(form)) {
        slot = slot.padStart(form.length + 1, '0');
        form = buildWord(kind, word, slot);
    }
    forms.add(form);
    return form;
}

/**
Keep identifiers in the primary input. Only the consistency rule may need another pass without them.
The fixer needs unique placeholders so that every protected word can be restored exactly once.
*/
function replaceWords(text: string, ranges: PostgresRange[], purpose: 'lint' | 'fix', ends: number[]) {
    const replacements: SqlReplacement[] = [];
    const forms = new Set<string>();
    const kept = purpose === 'fix' ? ['row'] : ['row', 'parameter'];
    let cursor = 0;
    let input = '';
    let references = '';
    let statement = 0;
    const ordered = ranges.toSorted((a, b) => a.start - b.start);
    for (const range of ordered) {
        const { start, end, kind } = range;
        const word = text.slice(start, end);
        input += text.slice(cursor, start);
        references += text.slice(cursor, start);
        cursor = end;
        if (kept.includes(kind)) {
            input += word;
            references += '0'.repeat([...word].length);
            continue;
        }
        const form = purpose === 'fix' ? buildFixWord(kind, word, text, forms) : buildWord(kind, word, '');
        while (start >= (ends[statement] ?? Infinity)) statement += 1;
        replacements.push({ ...range, at: input.length, word, form, statement });
        input += form;
        references += form;
    }
    return {
        text: input + text.slice(cursor),
        references: references === input ? undefined : references + text.slice(cursor),
        replacements,
    };
}

export async function buildSqlfluffInput(
    text: string,
    cache: RunCache,
    purpose: 'lint' | 'fix',
    body?: { original: string; queries: LintQuery[] },
): Promise<SqlfluffInput> {
    const source = buildSqlfluffSource(text);
    const ranges: PostgresRange[] = [];
    if (body === undefined) ranges.push(...(await listPostgresRanges(text, cache, source)));
    else {
        for (const query of body.queries) {
            const { line, column } = getPosition(
                body.original,
                query.start + query.text.length - query.text.trimStart().length,
            );
            const at = (source.starts[line - 1] ?? 0) + column - 1;
            const last = getPosition(body.original, query.start + query.text.length - 1);
            const end = (source.starts[last.line - 1] ?? 0) + last.column;
            const written = text.slice(at, end);
            ranges.push(...(await listPostgresRanges(written, cache, source, { at, names: query.names })));
        }
    }
    const ends: number[] = [];
    if (purpose === 'fix') {
        const { statements } = await parseSqlFile(text, cache);
        for (const { end } of statements) ends.push(end);
    }
    const input = replaceWords(text, ranges, purpose, ends);
    const starts = input.replacements.length === 0 ? source.starts : listLineStarts(input.text);
    return { ...input, source, starts };
}

/**
SQLFluff reports columns in Unicode characters. The source and replacement ranges use string offsets.
Only a replacement can change a column. No replacement changes a line number.
*/
export function mapSqlfluffFinding(finding: Finding, input: SqlfluffInput): Finding | undefined {
    const { line, column } = finding;
    if (line === undefined || column === undefined) return finding;
    const start = input.starts[line - 1];
    if (start === undefined) return finding;
    const lineText = input.text.slice(start, input.starts[line]);
    const offset = start + [...lineText].slice(0, column - 1).join('').length;
    let shift = 0;
    for (const { at, form, word } of input.replacements) {
        if (offset < at) break;
        if (offset < at + form.length) return undefined;
        shift += word.length - form.length;
    }
    return { ...finding, column: offset + shift - (input.source.starts[line - 1] ?? 0) + 1 };
}
