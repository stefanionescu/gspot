import { getRequired } from '#cli/system/maps.ts';
import { getTable } from '#cli/settings/tables.ts';
import { RAN_STATUSES } from '#cli/config/engine.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { parseSqlFile } from '#cli/parsers/code/sql.ts';
import { createCopy } from '#cli/engine/copies/files.ts';
import { readContents } from '#cli/system/files/reads.ts';
import type { Files, RunCache } from '#cli/types/system.ts';
import { applyLayoutEdits } from '#cli/configurations/text-edits.ts';
import { getConfigPath } from '#cli/engine/run/tool-runs/configs.ts';
import type { SqlCopy } from '#cli/types/configurations/language.ts';
import { listFileEdits } from '#cli/configurations/language/sql/keywords.ts';
import { POSTGRES_PARSER_DIALECTS } from '#cli/config/configurations/shared.ts';
import type { CommandFix, CheckSession, PlannedCheck } from '#cli/types/engine.ts';
import { runSqlFiles, buildSqlCopy } from '#cli/configurations/language/sql/copies.ts';
import { KEYWORD_RULES, SQL_COPY_WORD, SQL_FIX_REFUSAL } from '#cli/config/configurations/sql.ts';

/**
Each protected word occurs once in the copy. Refuse an edit that loses or duplicates one. The keyword check
runs before the command fixers, so put back the spacing it requires after SQLFluff formats the file.
*/
async function restoreSql(text: string, copy: SqlCopy, written: string, cache: RunCache): Promise<string | undefined> {
    const left = new Map(copy.replacements);
    const duplicates = new Set<string>();
    const restored = written.replaceAll(SQL_COPY_WORD, (word) => {
        const name = copy.replacements.get(word);
        if (name === undefined) return word;
        if (!left.delete(word)) duplicates.add(word);
        return name;
    });
    if (duplicates.size > 0 || left.size > 0) return undefined;
    const edits = await listFileEdits(restored, cache);
    const corrected = applyLayoutEdits(
        restored,
        edits.filter((edit) => edit.rule === KEYWORD_RULES.bracket),
    );
    if (corrected === text) return text;
    const parsed = await parseSqlFile(corrected, cache);
    const previous = await parseSqlFile(text, cache);
    if (parsed.error !== undefined && previous.error === undefined) return undefined;
    const verified = await buildSqlCopy(corrected, cache, 'fix');
    if (verified.replacements.size !== copy.replacements.size) return undefined;
    return corrected;
}

/**
Run both copies through the same filters. A correction can move a finding to a different line.
*/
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
    const next = await runSqlFiles(session, selected, after);
    if (!RAN_STATUSES.has(previous.status) || !RAN_STATUSES.has(next.status)) return new Set(after.keys());
    const groups = Map.groupBy(previous.findings, (f) => JSON.stringify([f.file, f.rule, f.message]));
    for (const finding of next.findings) {
        const key = JSON.stringify([finding.file, finding.rule, finding.message]);
        if (groups.get(key)?.pop() === undefined) unsafe.add(finding.file);
    }
    return unsafe;
}

async function writeCopies(files: Files, paths: string[], cache: RunCache) {
    const copies = new Map<string, SqlCopy>();
    const before = new Map<string, string>();
    for (const path of paths) {
        const file = files.read(path);
        if (file === undefined) continue;
        const text = file.bytes.toString('utf8');
        const copy = await buildSqlCopy(text, cache, 'fix');
        copies.set(path, copy);
        before.set(path, text);
        if (copy.text !== text) files.write(path, { ...file, bytes: Buffer.from(copy.text) });
    }
    return { before, copies, files, cache };
}

async function readCorrections(state: Awaited<ReturnType<typeof writeCopies>>, paths: string[]) {
    const { before, copies, files, cache } = state;
    const after = new Map<string, string>();
    const refused: string[] = [];
    for (const path of paths) {
        const text = getRequired(before, path, 'SQL source');
        const copy = getRequired(copies, path, 'SQL copy');
        const written = files.read(path)?.bytes.toString('utf8');
        const fixed = written === undefined ? undefined : await restoreSql(text, copy, written, cache);
        if (fixed === undefined) refused.push(path);
        else if (fixed !== text) after.set(path, fixed);
    }
    return { refused, after, before };
}

function writeCorrections(
    session: CheckSession,
    unsafe: Set<string>,
    corrections: Awaited<ReturnType<typeof readCorrections>>,
): string[] {
    const { refused, after, before } = corrections;
    const target = openFiles(session.root);
    const changed: string[] = [];
    for (const [path, text] of after) {
        const file = target.read(path);
        if (unsafe.has(path) || file?.bytes.toString('utf8') !== before.get(path) || file === undefined)
            refused.push(path);
        else {
            target.write(path, { ...file, bytes: Buffer.from(text) });
            changed.push(path);
        }
    }
    return changed;
}

export const fixSqlfluff: CommandFix = async (session, planned, run) => {
    if (!POSTGRES_PARSER_DIALECTS.has(getTable(planned.scope.settings, 'sql').dialect)) return run(session.root);
    const paths = planned.files.map((file) => file.path);
    using folder = await createCopy(session, [getConfigPath(session, planned, 'sqlfluff'), ...paths]);
    const files = openFiles(folder.path);
    const state = await writeCopies(files, paths, session.cache);
    const { result } = await run(folder.path);
    if (result.status === 'failed' || result.status === 'canceled') return { result: { ...result, changed: [] } };
    const corrections = await readCorrections(state, result.changed);
    const { before, after, refused } = corrections;
    const unsafe = await listUnsafeFiles(session, planned, before, after);
    const changed = writeCorrections(session, unsafe, corrections);
    const contents = readContents(session.root, paths);
    if (refused.length > 0)
        return {
            result: { ...result, changed, status: 'failed', note: `${SQL_FIX_REFUSAL} ${refused.join(', ')}` },
            contents,
        };
    return { result: { ...result, changed, status: changed.length > 0 ? 'changed' : 'unchanged' }, contents };
};
