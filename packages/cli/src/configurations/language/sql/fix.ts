import { getTable } from '#cli/settings/tables.ts';
import { getRequired } from '#cli/system/tables.ts';
import { RAN_STATUSES } from '#cli/config/engine.ts';
import type { RunCache, FileSystem } from '#cli/types/system.ts';
import { findFunctionBody } from '#cli/parsers/code/sql/bodies.ts';
import { parseSqlFile } from '#cli/parsers/code/sql/statements.ts';
import { runSqlFiles } from '#cli/configurations/language/sql/lint.ts';
import type { SqlFile, PostgresToken } from '#cli/types/parsers/sql.ts';
import { applyEdits, listLineStarts } from '#cli/system/text/positions.ts';
import type { SqlfluffInput } from '#cli/types/configurations/language.ts';
import { listFileEdits } from '#cli/configurations/language/sql/keywords.ts';
import { POSITION_KEYS } from '#cli/config/configurations/postgres/layout.ts';
import { POSTGRES_PARSER_DIALECTS } from '#cli/config/configurations/shared.ts';
import { SQL_COPY_WORD, SQL_FIX_REFUSAL } from '#cli/config/configurations/sql.ts';
import { listSqlTokens, listPostgresTokens } from '#cli/parsers/code/sql/tokens.ts';
import { buildSqlfluffInput } from '#cli/configurations/language/sql/sqlfluff-input.ts';
import type { Finding, CommandFix, CheckSession, PlannedCheck } from '#cli/types/engine.ts';

function getTokenPosition(tokens: PostgresToken[], at: number) {
    const index = tokens.findIndex(({ end }) => at < end);
    const token = tokens[index];
    return [index, token?.text.toLowerCase(), at - (token?.start ?? 0)];
}

/**
A finding stays at the same token after a reindent or a line break. Count the words within
a quoted body separately because PostgreSQL treats its entire text as a single token.
*/
async function listFindingKeys(text: string, findings: Finding[], cache: RunCache): Promise<string[]> {
    const starts = listLineStarts(text);
    const { statements, source } = await parseSqlFile(text, cache);
    const tokens = listPostgresTokens(source);
    const bodies = new Map<number, { start: number; end: number; tokens: PostgresToken[] }>();
    for (const [index, statement] of statements.entries()) {
        if (statement.kind !== 'CreateFunctionStmt' && statement.kind !== 'DoStmt') continue;
        const body = findFunctionBody(text, statement);
        if (body === undefined) continue;
        bodies.set(index, {
            start: body.start,
            end: body.start + body.text.length,
            tokens: listPostgresTokens(body.text),
        });
    }
    return findings.map(({ line = 1, column = 1, rule, message }) => {
        const offset = (starts[line - 1] ?? 0) + column - 1;
        const index = statements.findIndex(({ end }) => offset <= end);
        const body = bodies.get(index);
        const isInBody = body !== undefined && offset >= body.start && offset < body.end;
        const position = isInBody
            ? getTokenPosition(body.tokens, offset - body.start)
            : getTokenPosition(tokens, offset);
        return JSON.stringify([rule, message, index, isInBody, position]);
    });
}

async function listUnsafeFiles(
    session: CheckSession,
    planned: PlannedCheck,
    before: Map<string, string>,
    after: Map<string, string>,
): Promise<Set<string>> {
    const files = planned.files.filter((file) => after.has(file.path));
    const unsafe = new Set<string>();
    if (files.length === 0) return unsafe;
    const selected = { ...planned, files };
    const sources = new Map(files.map(({ path }) => [path, getRequired(before, path, 'SQL source')]));
    const previous = await runSqlFiles(session, selected, sources);
    if (!RAN_STATUSES.has(previous.status)) return new Set(after.keys());
    const next = await runSqlFiles(session, selected, after);
    if (!RAN_STATUSES.has(next.status) || next.findings.some(({ file }) => !after.has(file)))
        return new Set(after.keys());
    const groups = Map.groupBy(previous.findings, ({ file }) => file);
    const corrected = Map.groupBy(next.findings, ({ file }) => file);
    for (const [path, findings] of corrected) {
        const priorKeys = await listFindingKeys(
            getRequired(before, path, 'SQL source'),
            groups.get(path) ?? [],
            session.cache,
        );
        const nextKeys = await listFindingKeys(getRequired(after, path, 'corrected SQL'), findings, session.cache);
        const remaining = Map.groupBy(priorKeys, (key) => key);
        if (nextKeys.some((key) => remaining.get(key)?.pop() === undefined)) unsafe.add(path);
    }
    return unsafe;
}

// Each protected word has to occur exactly once in the same order.
function restoreWords(copy: SqlfluffInput, written: string): string | undefined {
    const byForm = new Map(copy.replacements.map((range) => [range.form, range]));
    const seen: string[] = [];
    const restored = written.replaceAll(SQL_COPY_WORD, (word) => {
        const range = byForm.get(word);
        if (range === undefined) return word;
        seen.push(word);
        return range.word;
    });
    if (seen.length !== byForm.size || copy.replacements.some(({ form }, index) => form !== seen[index]))
        return undefined;
    return restored;
}

// Positions change during formatting. Compare psql commands and variables separately because
// the PostgreSQL parser sees them as spaces or dummy literals.
function getSqlSignature(text: string, parsed: SqlFile): string | undefined {
    if (parsed.error !== undefined) return undefined;
    const statements = parsed.statements.map(({ kind, fields }) => [kind, fields]);
    const commands = listSqlTokens(text)
        .filter(({ kind }) => kind === 'command' || kind === 'variable')
        .map(({ start, end }) => text.slice(start, end))
        .toArray();
    return JSON.stringify([statements, commands], (key, field: unknown) =>
        POSITION_KEYS.has(key) ? undefined : field,
    );
}

async function restoreSql(
    text: string,
    copy: SqlfluffInput,
    written: string,
    cache: RunCache,
): Promise<string | undefined> {
    const restored = restoreWords(copy, written);
    if (restored === undefined) return undefined;
    const corrected = applyEdits(restored, await listFileEdits(restored, cache));
    if (corrected === text) return text;
    const parsed = await parseSqlFile(corrected, cache);
    if (parsed.error !== undefined) return undefined;
    const remaining = await listFileEdits(corrected, cache);
    if (remaining.length > 0) return undefined;
    // Keyword edits apply to quoted bodies too. Compare both sides after the same edits.
    const expected = applyEdits(text, await listFileEdits(text, cache));
    const previous = await parseSqlFile(expected, cache);
    if (getSqlSignature(expected, previous) !== getSqlSignature(corrected, parsed)) return undefined;
    const verified = await buildSqlfluffInput(corrected, cache, 'fix');
    if (
        verified.replacements.length !== copy.replacements.length ||
        verified.replacements.some(({ word, kind, statement }, index) => {
            const before = copy.replacements[index];
            return before?.word !== word || before.kind !== kind || before.statement !== statement;
        })
    )
        return undefined;
    return corrected;
}

async function writeCopies(fileSystem: FileSystem, paths: string[], cache: RunCache) {
    const copies = new Map<string, SqlfluffInput>();
    const before = new Map<string, string>();
    for (const path of paths) {
        const file = fileSystem.read(path);
        if (file === undefined) continue;
        const text = file.bytes.toString('utf8');
        const copy = await buildSqlfluffInput(text, cache, 'fix');
        copies.set(path, copy);
        before.set(path, text);
        if (copy.text !== text) fileSystem.write(path, { ...file, bytes: Buffer.from(copy.text) });
    }
    return { before, copies, fileSystem, cache };
}

async function readCorrections(state: Awaited<ReturnType<typeof writeCopies>>, paths: string[]) {
    const { before, copies, fileSystem, cache } = state;
    const after = new Map<string, string>();
    const refused: string[] = [];
    for (const path of paths) {
        const text = getRequired(before, path, 'SQL source');
        const copy = getRequired(copies, path, 'SQL copy');
        const written = fileSystem.read(path)?.bytes.toString('utf8');
        const fixed = written === undefined ? undefined : await restoreSql(text, copy, written, cache);
        if (fixed === undefined) refused.push(path);
        else if (fixed !== text) after.set(path, fixed);
    }
    return { refused, after, before };
}

export const fixSqlfluff: CommandFix = async (session, planned, fileSystem, run) => {
    if (!POSTGRES_PARSER_DIALECTS.has(getTable(planned.scope.settings, 'sql').dialect)) {
        await run();
        return undefined;
    }
    const paths = planned.files.map(({ path }) => path);
    const state = await writeCopies(fileSystem, paths, session.cache);
    await run();
    const { before, after, refused } = await readCorrections(state, paths);
    const unsafe = await listUnsafeFiles(session, planned, before, after);
    refused.push(...unsafe);
    // Even an unchanged statement can still contain temporary words from the SQLFluff input.
    for (const [path, source] of before) {
        if (refused.includes(path)) continue;
        const contents = fileSystem.read(path);
        if (contents === undefined) throw new Error(`Missing SQLFluff candidate for ${path}.`);
        const bytes = Buffer.from(after.get(path) ?? source);
        if (!contents.bytes.equals(bytes)) fileSystem.write(path, { ...contents, bytes });
    }
    return refused.length === 0 ? undefined : { refused, note: `${SQL_FIX_REFUSAL} ${refused.join(', ')}` };
};
