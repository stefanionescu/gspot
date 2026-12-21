import { getTable } from '#cli/settings/tables.ts';
import { findValueAt } from '#cli/system/tables.ts';
import { PRIVATE_FILE } from '#cli/config/system.ts';
import type { SqlFile } from '#cli/types/parsers.ts';
import type { RunCache } from '#cli/types/system.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { createCopy } from '#cli/engine/copies/files.ts';
import { replaceRanges } from '#cli/system/text/positions.ts';
import { runCommandCheck } from '#cli/engine/run/tool-runs/check.ts';
import { getConfigPath } from '#cli/engine/run/tool-runs/configs.ts';
import { POSTGRES_PARSER_DIALECTS } from '#cli/config/configurations/shared.ts';
import type { CheckResult, CheckSession, PlannedCheck } from '#cli/types/engine.ts';
import type { SqlCopy, PostgresRange, SqlfluffSource } from '#cli/types/configurations/language.ts';
import { buildSqlfluffSource, isSqlfluffFindingKept } from '#cli/configurations/language/sql/misreads.ts';
import { parseSqlFile, walkSqlNodes, listSqlTokens, listNodeFields, listTextOffsets } from '#cli/parsers/code/sql.ts';

import {
    OFFSET_ZERO,
    PARAMETER_WORD,
    SAVEPOINT_KINDS,
    PARAMETER_LETTERS,
    QUALIFIED_OPERATOR,
} from '#cli/config/configurations/sql.ts';

function* listParameterLocations(body: unknown, names: Map<string | undefined, number>): Generator<[number, number]> {
    for (const [kind, node] of walkSqlNodes(body)) {
        if (kind !== 'ColumnRef') continue;
        const fields = node['fields'];
        if (!Array.isArray(fields) || fields.length !== 1) continue;
        const name = findValueAt(fields, [0, 'String', 'sval']);
        const location = node['location'];
        const position = typeof name === 'string' ? names.get(name) : undefined;
        if (position !== undefined && typeof location === 'number') yield [location, position];
    }
}

/**
Postgres folds unquoted names in both the signature and the query. A single field distinguishes a parameter
from a qualified column, even when the column has the same name.
*/
function listParameterRanges(text: string, parsed: SqlFile): PostgresRange[] {
    const locations = new Map<number, number>();
    for (const statement of parsed.statements) {
        if (statement.kind !== 'CreateFunctionStmt') continue;
        const names = new Map(
            listNodeFields(statement.fields.parameters, 'FunctionParameter')
                .filter(({ mode }) => mode !== 'FUNC_PARAM_TABLE' && mode !== 'FUNC_PARAM_OUT')
                .map(({ name }, index) => [name, index + 1]),
        );
        for (const [at, position] of listParameterLocations(statement.fields.sql_body, names))
            locations.set(at, position);
    }
    const positions = locations.values().toArray();
    return listTextOffsets(parsed.source, locations.keys().toArray()).flatMap((start, index) => {
        if (start === undefined) return [];
        const word = PARAMETER_WORD.exec(text.slice(start))?.[0];
        return word === undefined
            ? []
            : [{ start, end: start + word.length, kind: 'parameter', position: positions[index] ?? 0 }];
    });
}

function listOperatorRanges(text: string): PostgresRange[] {
    const tokens = listSqlTokens(text).toArray();
    return text
        .matchAll(QUALIFIED_OPERATOR)
        .filter(({ index }) => !tokens.some(({ start, end }) => index >= start && index < end))
        .map(({ index, 0: word }) => ({ start: index, end: index + word.length, kind: 'operator' as const }))
        .toArray();
}

function listSavepoints(text: string, parsed: SqlFile): PostgresRange[] {
    const ranges: PostgresRange[] = [];
    for (const statement of parsed.statements) {
        if (statement.kind !== 'TransactionStmt' || !SAVEPOINT_KINDS.has(statement.fields.kind ?? '')) continue;
        const sql = text.slice(statement.start, statement.end);
        const comments = listSqlTokens(sql).filter(
            (token) => token.kind === 'line-comment' || token.kind === 'block-comment',
        );
        const code = replaceRanges(sql, ' '.repeat(sql.length), comments.toArray());
        const start = statement.start + code.length - code.trimStart().length;
        ranges.push({ start, end: statement.start + code.trimEnd().length, kind: 'savepoint' });
    }
    return ranges;
}

function buildWord(kind: PostgresRange['kind'], width: number, slot: string): string {
    if (kind === 'savepoint') return `SELECT ${slot.padStart(width - 'SELECT '.length, '0')}`;
    if (kind === 'operator') return `OPERATOR (g${slot.padStart(width - 'OPERATOR (g.=)'.length, '0')}.=)`;
    return `$${slot.padStart(width - 1, '0')}`;
}

// SQLFluff treats a comparison of two $n placeholders as a constant expression. A psql variable
// is a parameter in its grammar, so it also leaves comparisons with literal values alone.
function buildLintWord(kind: PostgresRange['kind'], width: number, position?: number): string {
    if (position === undefined) return buildWord(kind, width, '');
    if (width === 1) return String(position).slice(-1);
    const letter = PARAMETER_LETTERS.charAt((position - 1) % PARAMETER_LETTERS.length);
    return `:${letter}${position}`.slice(0, width).padEnd(width, 'p');
}

/**
The lint copy keeps each token's width. In the fixer copy each replacement has its own spelling, absent from
the input, so that a moved or reformatted expression keeps the name or operator it started with.
*/
function buildCopy(text: string, ranges: PostgresRange[], purpose: 'lint' | 'fix'): SqlCopy {
    const replacements = new Map<string, string>();
    let cursor = 0;
    let copy = '';
    const sorted = ranges.toSorted((a, b) => a.start - b.start);
    for (const { kind, start, end, position } of sorted) {
        const word = text.slice(start, end);
        const width = [...word].length;
        if (purpose === 'lint') {
            copy += text.slice(cursor, start) + buildLintWord(kind, width, position);
            cursor = end;
            continue;
        }
        let slot = String(replacements.size + 1);
        let form = buildWord(kind, width, slot);
        while (text.includes(form) || replacements.has(form)) {
            slot = `0${slot}`;
            form = buildWord(kind, width, slot);
        }
        replacements.set(form, word);
        copy += text.slice(cursor, start) + form;
        cursor = end;
    }
    return { text: copy + text.slice(cursor), replacements };
}

/**
Match the offset expression to its own SELECT. A limit on a surrounding query has no effect on the rows
that pass through an inner OFFSET 0. The tree stores the integer zero as an empty ival object.
*/
export async function listPlanningOffsets(text: string, cache: RunCache): Promise<number[]> {
    const matches = text.matchAll(OFFSET_ZERO).toArray();
    if (matches.length === 0) return [];
    const parsed = await parseSqlFile(text, cache);
    const locations = walkSqlNodes(parsed.statements).flatMap(([, node]) => {
        if (node['limitCount'] !== undefined || node['limitOffset'] === undefined) return [];
        const value = findValueAt(node, ['limitOffset', 'A_Const']);
        const location = findValueAt(value, ['location']);
        return typeof location === 'number' && findValueAt(value, ['ival']) !== undefined ? [location] : [];
    });
    const starts = new Set(listTextOffsets(parsed.source, locations.toArray()));
    return matches.filter((match) => starts.has(match.index + match[0].length - 1)).map((match) => match.index);
}

export async function buildSqlCopy(text: string, cache: RunCache, purpose: 'lint' | 'fix'): Promise<SqlCopy> {
    const parsed = await parseSqlFile(text, cache);
    const ranges = listParameterRanges(text, parsed);
    ranges.push(...listOperatorRanges(text), ...listSavepoints(text, parsed));
    return buildCopy(text, ranges, purpose);
}

export async function runSqlFiles(
    session: CheckSession,
    planned: PlannedCheck,
    texts: Map<string, string>,
): Promise<CheckResult> {
    const isPostgres = POSTGRES_PARSER_DIALECTS.has(getTable(planned.scope.settings, 'sql').dialect);
    const sources = new Map<string, SqlfluffSource>();
    for (const [path, text] of texts) {
        const source = buildSqlfluffSource(text);
        if (isPostgres) source.planning = new Set(await listPlanningOffsets(text, session.cache));
        sources.set(path, source);
    }
    using folder = isPostgres ? await createCopy(session, [getConfigPath(session, planned, 'sqlfluff')]) : undefined;
    if (folder !== undefined) {
        const files = openFiles(folder.path);
        for (const [path, text] of texts) {
            const copy = await buildSqlCopy(text, session.cache, 'lint');
            files.write(path, { bytes: Buffer.from(copy.text), mode: PRIVATE_FILE });
        }
    }
    const ran = await runCommandCheck(session, planned, folder === undefined ? {} : { root: folder.path });
    return {
        ...ran,
        findings: ran.findings.filter((finding) =>
            isSqlfluffFindingKept(finding, sources.get(finding.file) ?? buildSqlfluffSource('')),
        ),
    };
}
