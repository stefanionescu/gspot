import { getTable } from '#cli/settings/tables.ts';
import { findValueAt } from '#cli/system/tables.ts';
import { PRIVATE_FILE } from '#cli/config/system.ts';
import type { SqlFile } from '#cli/types/parsers.ts';
import type { RunCache } from '#cli/types/system.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { createCopy } from '#cli/engine/copies/files.ts';
import { runCommandCheck } from '#cli/engine/run/tool-runs/check.ts';
import { getConfigPath } from '#cli/engine/run/tool-runs/configs.ts';
import { POSTGRES_PARSER_DIALECTS } from '#cli/config/configurations/shared.ts';
import type { SqlCopy, PostgresRange } from '#cli/types/configurations/language.ts';
import type { CheckResult, CheckSession, PlannedCheck } from '#cli/types/engine.ts';
import { PARAMETER_WORD, QUALIFIED_OPERATOR } from '#cli/config/configurations/sql.ts';
import { buildSqlfluffSource, isSqlfluffFindingKept } from '#cli/configurations/language/sql/misreads.ts';
import { parseSqlFile, walkSqlNodes, listSqlTokens, listNodeFields, listTextOffsets } from '#cli/parsers/code/sql.ts';

function* listParameterLocations(body: unknown, names: Set<string | undefined>): Generator<number> {
    for (const [kind, node] of walkSqlNodes(body)) {
        if (kind !== 'ColumnRef') continue;
        const fields = node['fields'];
        if (!Array.isArray(fields) || fields.length !== 1) continue;
        const name = findValueAt(fields, [0, 'String', 'sval']);
        const location = node['location'];
        if (typeof name === 'string' && names.has(name) && typeof location === 'number') yield location;
    }
}

/**
Postgres folds unquoted names in both the signature and the query. A single field distinguishes a parameter
from a qualified column, even when the column has the same name.
*/
function listParameterRanges(text: string, parsed: SqlFile): PostgresRange[] {
    const locations = new Set<number>();
    for (const statement of parsed.statements) {
        if (statement.kind !== 'CreateFunctionStmt') continue;
        const names = new Set(
            listNodeFields(statement.fields.parameters, 'FunctionParameter')
                .filter(({ mode }) => mode !== 'FUNC_PARAM_TABLE' && mode !== 'FUNC_PARAM_OUT')
                .map(({ name }) => name),
        );
        for (const location of listParameterLocations(statement.fields.sql_body, names)) locations.add(location);
    }
    return listTextOffsets(parsed.source, [...locations]).flatMap((start) => {
        if (start === undefined) return [];
        const word = PARAMETER_WORD.exec(text.slice(start))?.[0];
        return word === undefined ? [] : [{ start, end: start + word.length, kind: 'parameter' }];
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

function buildWord(kind: PostgresRange['kind'], width: number, slot: string): string {
    if (kind === 'operator') return `OPERATOR (g${slot.padStart(width - 'OPERATOR (g.=)'.length, '0')}.=)`;
    if (width === 1 && slot === '') return '0';
    return `$${slot.padStart(width - 1, '0')}`;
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
    for (const { kind, start, end } of sorted) {
        const word = text.slice(start, end);
        const width = [...word].length;
        let slot = purpose === 'fix' ? String(replacements.size + 1) : '';
        let form = buildWord(kind, width, slot);
        if (purpose === 'fix') {
            while (text.includes(form) || replacements.has(form)) {
                slot = `0${slot}`;
                form = buildWord(kind, width, slot);
            }
        }
        replacements.set(form, word);
        copy += text.slice(cursor, start) + form;
        cursor = end;
    }
    return { text: copy + text.slice(cursor), replacements };
}

export async function buildSqlCopy(text: string, cache: RunCache, purpose: 'lint' | 'fix'): Promise<SqlCopy> {
    const parsed = await parseSqlFile(text, cache);
    const ranges = listParameterRanges(text, parsed);
    ranges.push(...listOperatorRanges(text));
    return buildCopy(text, ranges, purpose);
}

export async function runSqlFiles(
    session: CheckSession,
    planned: PlannedCheck,
    texts: Map<string, string>,
): Promise<CheckResult> {
    const isPostgres = POSTGRES_PARSER_DIALECTS.has(getTable(planned.scope.settings, 'sql').dialect);
    const sources = new Map([...texts].map(([path, text]) => [path, buildSqlfluffSource(text)]));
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
