import pLimit from 'p-limit';
import { isUtf8 } from 'node:buffer';
import { isActive } from '#cli/engine/plan/checks.ts';
import { compareText } from '#cli/system/text/order.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import type { TrackedFile } from '#cli/types/repository.ts';
import { CheckStop, GspotError } from '#cli/system/errors.ts';
import { isSameContents } from '#cli/system/files/bounded.ts';
import { limitProcess } from '#cli/engine/run/tool-runs/pool.ts';
import type { FileSystem, FileContents } from '#cli/types/system.ts';
import { FIX_ROUNDS, FIX_CANCELED_MESSAGE } from '#cli/config/engine.ts';
import { parseSource, detectGrammar } from '#cli/parsers/code/grammars.ts';
import { listFixPaths, runFixCommand } from '#cli/engine/run/tool-runs/fix.ts';
import { listConflictedPaths, listConflictMarkerLines } from '#cli/repository/files/conflicts.ts';

import type {
    Run,
    FixRun,
    FixJob,
    FixFiles,
    FixReport,
    FixResult,
    PendingFix,
    BuiltInFix,
    PlannedCheck,
    CheckSession,
    FixerPlannedCheck,
} from '#cli/types/engine.ts';

function mergeFixResults(first: FixResult, next: FixResult): FixResult {
    const changed = [...new Set([...first.changed, ...next.changed])];
    if (next.status === 'failed' || next.status === 'canceled') return { ...next, changed };
    return { check: next.check, status: changed.length === 0 ? next.status : 'changed', changed };
}

/**
Find the result of a fix that does not run: canceled once the run is interrupted, or else skipped.
*/
function findIdleFix(session: CheckSession, planned: PlannedCheck): FixResult | undefined {
    if (session.cancelSignal?.aborted === true) return buildFixResult(session, planned, []);
    if (planned.skip !== undefined || !isActive(planned, session.selection))
        return { check: planned.check.id, status: 'skipped', changed: [] };
    return undefined;
}

function stoppedFix(session: CheckSession, check: string, error: unknown): FixResult {
    if (session.cancelSignal?.aborted === true)
        return { check, status: 'canceled', changed: [], note: FIX_CANCELED_MESSAGE };
    if (error instanceof CheckStop && error.status === 'skipped') return { check, status: 'skipped', changed: [] };
    if (error instanceof GspotError || error instanceof CheckStop)
        return { check, status: 'failed', changed: [], note: error.message };
    throw error;
}

async function runFixer(session: CheckSession, planned: FixerPlannedCheck, drafts: FixFiles): Promise<FixRun> {
    const idle = findIdleFix(session, planned);
    if (idle !== undefined) return { result: idle };
    try {
        return await runFixCommand(session, planned, drafts);
    } catch (error) {
        return { result: stoppedFix(session, planned.check.id, error) };
    }
}

async function runBuiltInFix(session: CheckSession, planned: PlannedCheck, fix: BuiltInFix): Promise<FixResult> {
    const check = planned.check.id;
    const idle = findIdleFix(session, planned);
    if (idle !== undefined) return idle;
    // A fix in code writes to the working tree, and a copy of a revision is not the working tree.
    if (session.root !== session.workTree) return { check, status: 'skipped', changed: [] };
    try {
        return buildFixResult(session, planned, await fix(session, planned));
    } catch (error) {
        return stoppedFix(session, check, error);
    }
}

async function runBuiltInFixes(
    session: CheckSession,
    plannedChecks: PlannedCheck[],
    codes: Run['codes'],
): Promise<FixResult[]> {
    const results: FixResult[] = [];
    for (const planned of plannedChecks) {
        const fix = codes.get(planned.check.id)?.fix;
        if (fix !== undefined) results.push(await runBuiltInFix(session, planned, fix));
    }
    return results;
}

function listPendingFixes(jobs: FixJob[], drafts: FixFiles): PendingFix[] {
    return jobs.flatMap((job) => {
        const { planned, result, contents } = job;
        if (result.status !== 'changed' && result.status !== 'unchanged') return [];
        const files = planned.files.filter(({ path }) => {
            const draft = drafts.get(path);
            return draft !== undefined && contents.has(path) && !isSameContents(contents.get(path), draft);
        });
        return files.length === 0 ? [] : [{ job, planned: { ...planned, files, triggerPaths: [] } }];
    });
}

function refuseFiles(results: FixResult[], paths: string[], note: string): void {
    for (const [index, result] of results.entries()) {
        if (!result.changed.some((path) => paths.includes(path))) continue;
        const changed = result.changed.filter((path) => !paths.includes(path));
        results[index] = {
            check: result.check,
            changed,
            status: 'failed',
            note: result.status === 'failed' ? `${result.note} ${note}` : note,
        };
    }
}

async function runFixerRound(session: CheckSession, pending: PendingFix[], drafts: FixFiles): Promise<void> {
    // Each copy can start more than one process. Limit the copies independently of the process pool.
    const limitCopies = pLimit(limitProcess.concurrency);
    const groups = Map.groupBy(pending, ({ planned }) => planned.check.id);
    for (const group of groups.values()) {
        const fixed = await limitCopies.map(group, async ({ job, planned }) => ({
            job,
            run: await runFixer(session, planned, drafts),
        }));
        for (const { job, run } of fixed) {
            job.result = mergeFixResults(job.result, run.result);
            if (run.contents === undefined) continue;
            for (const [path, value] of run.contents) {
                job.contents.set(path, value);
                drafts.set(path, value);
            }
        }
    }
}

async function runFixerRounds(
    session: CheckSession,
    checks: FixerPlannedCheck[],
    drafts: FixFiles,
): Promise<FixResult[]> {
    const jobs = checks.map((planned): FixJob => ({
        planned,
        contents: new Map(),
        result: { check: planned.check.id, status: 'skipped', changed: [] },
    }));
    let pending = jobs.map((job) => ({ job, planned: job.planned }));
    for (let round = 0; round < FIX_ROUNDS && pending.length > 0; round += 1) {
        await runFixerRound(session, pending, drafts);
        pending = session.cancelSignal?.aborted === true ? [] : listPendingFixes(jobs, drafts);
    }
    const reports = jobs.map(({ result }) => result);
    if (pending.length > 0) {
        const paths = listFixPaths(pending.map(({ planned }) => planned));
        const ids = reports
            .filter((result) => result.changed.some((path) => paths.includes(path)))
            .map((result) => result.check);
        refuseFiles(
            reports,
            paths,
            `${ids.join(', ')} still disagree after ${String(FIX_ROUNDS)} rounds on ${paths.join(', ')}.`,
        );
        for (const path of paths) drafts.delete(path);
    }
    return reports;
}

async function isBrokenByFix(file: TrackedFile, before: FixFiles, after: FixFiles): Promise<boolean> {
    const grammar = detectGrammar(file);
    if (grammar === undefined) return false;
    const previous = before.get(file.path);
    const fixed = after.get(file.path);
    if (previous === undefined || fixed === undefined) return false;
    using previousTree = await parseSource(grammar, previous.bytes.toString('utf8'));
    if (previousTree.rootNode.hasError) return false;
    using fixedTree = await parseSource(grammar, fixed.bytes.toString('utf8'));
    return fixedTree.rootNode.hasError;
}

async function listBrokenFiles(changed: TrackedFile[], before: FixFiles, after: FixFiles): Promise<string[]> {
    const broken = await Promise.all(changed.map((file) => isBrokenByFix(file, before, after)));
    return changed.filter((_, index) => broken[index] === true).map(({ path }) => path);
}

function buildFixResult(session: CheckSession, planned: PlannedCheck, changed: string[]): FixResult {
    const check = planned.check.id;
    if (session.cancelSignal?.aborted === true)
        return { check, changed, status: 'canceled', note: FIX_CANCELED_MESSAGE };
    return { check, changed, status: changed.length === 0 ? 'unchanged' : 'changed' };
}

function assertUnchanged(fileSystem: FileSystem, path: string, before: FileContents | undefined): void {
    const onDisk = fileSystem.read(path);
    if (isSameContents(onDisk, before)) return;
    throw new GspotError('writing', `${path} changed while the fixer ran. gspot kept your edit.`);
}

function writeFixes(fileSystem: FileSystem, drafts: FixFiles, before: FixFiles, results: FixResult[]): string[] {
    const accepted: string[] = [];
    for (const [path, draft] of drafts) {
        try {
            assertUnchanged(fileSystem, path, before.get(path));
            if (draft === undefined) fileSystem.deleteFile(path);
            else fileSystem.write(path, draft);
            accepted.push(path);
        } catch (error) {
            if (!(error instanceof GspotError)) throw error;
            refuseFiles(results, [path], error.message);
        }
    }
    return accepted;
}

async function applyFixes(session: CheckSession, checks: FixerPlannedCheck[], paths: string[]) {
    const fileSystem = openFileSystem(session.root);
    const before: FixFiles = new Map(paths.map((path) => [path, fileSystem.read(path)]));
    const drafts = new Map(before);
    const results = await runFixerRounds(session, checks, drafts);
    const edits = new Map(drafts.entries().filter(([path, draft]) => !isSameContents(draft, before.get(path))));
    const tracked = session.repository.files.filter(({ path }) => edits.has(path));
    const broken = await listBrokenFiles(tracked, before, edits);
    if (session.cancelSignal?.aborted === true) {
        const canceled = results.map((result): FixResult => {
            if (result.status !== 'changed') return { ...result, changed: [] };
            return { check: result.check, status: 'canceled', changed: [], note: FIX_CANCELED_MESSAGE };
        });
        return { results: canceled, changed: [], broken: [] };
    }
    for (const path of broken) edits.delete(path);
    const accepted = writeFixes(fileSystem, edits, before, results);
    for (const result of results) {
        result.changed = result.changed.filter((path) => accepted.includes(path));
        if (result.changed.length === 0 && result.status === 'changed') result.status = 'unchanged';
    }
    return { results, changed: accepted, broken };
}

/**
Read the text left by earlier fixes. Finish parsing every edit before writing any of them.
*/
export async function fixSourceFiles<Source extends { path: string }>(
    session: CheckSession,
    sources: Source[],
    edit: (source: Source, text: string) => Promise<string>,
): Promise<string[]> {
    const fileSystem = openFileSystem(session.root);
    const changes = await Promise.all(
        sources.map(async (source) => {
            const { path } = source;
            const before = fileSystem.read(path);
            if (before === undefined || !isUtf8(before.bytes)) return [];
            const text = before.bytes.toString('utf8');
            if (listConflictMarkerLines(text).length > 0) return [];
            const written = await edit(source, text);
            return written === text
                ? []
                : [{ path, before, after: { bytes: Buffer.from(written), mode: before.mode } }];
        }),
    );
    session.cancelSignal?.throwIfAborted();
    const writes = changes.flat();
    for (const { path, before } of writes) assertUnchanged(fileSystem, path, before);
    for (const { path, after } of writes) fileSystem.write(path, after);
    return writes.map(({ path }) => path);
}

/**
Run the fixes of the planned checks. The fixes in check code run first, so that the fixer commands read the generated
config files that those fixes rewrite.
*/
export async function runFixers(
    session: CheckSession,
    plannedChecks: PlannedCheck[],
    codes: Run['codes'],
): Promise<FixReport> {
    // Some configurations can read more files than they may change. A paired fixer may also handle
    // both edits in one draft. Keep the full plan for the checks that follow.
    const selected: PlannedCheck[] = [];
    for (const planned of plannedChecks) {
        const select = codes.get(planned.check.id)?.selectFixFiles;
        if (select === undefined || findIdleFix(session, planned) !== undefined) selected.push(planned);
        else selected.push({ ...planned, files: await select(session, planned, plannedChecks) });
    }
    const written = await runBuiltInFixes(session, selected, codes);
    const fixable = selected.filter((planned): planned is FixerPlannedCheck => planned.check.fix !== undefined);
    const conflicted = listConflictedPaths(session.root, listFixPaths(fixable));
    const checks = fixable.map((planned) => ({
        ...planned,
        fixCommand: codes.get(planned.check.id)?.fixCommand,
        files: planned.files.filter((file) => !conflicted.includes(file.path)),
        triggerPaths: planned.triggerPaths.filter((path) => !conflicted.includes(path)),
    }));
    const paths = listFixPaths(checks).toSorted((a, b) => compareText(a, b));
    const { results, changed, broken } = await applyFixes(session, checks, paths);
    return {
        results: [...written, ...results],
        changed: [...new Set([...written.flatMap((result) => result.changed), ...changed])],
        broken,
        conflicted,
    };
}
