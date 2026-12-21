import { getRequired } from '#cli/system/maps.ts';
import { findTool } from '#cli/manifests/tools.ts';
import { GspotError } from '#cli/system/errors.ts';
import type { Tool } from '#cli/types/manifests.ts';
import { isActive } from '#cli/engine/plan/checks.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { compareText } from '#cli/system/text/order.ts';
import { readContents } from '#cli/system/files/reads.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import type { TrackedFile } from '#cli/types/repository.ts';
import type { PathBytes, SpawnResult } from '#cli/types/system.ts';
import { isReportedCrash } from '#cli/engine/run/tool-runs/failures.ts';
import { FIX_ROUNDS, FIX_CANCELED_MESSAGE } from '#cli/config/engine.ts';
import { listConflictedPaths } from '#cli/repository/files/conflicts.ts';
import { parseSource, detectGrammar } from '#cli/parsers/code/grammars.ts';
import { prepareCommandLaunch, runPooledToolProcess } from '#cli/engine/run/tool-runs/launch.ts';

import type {
    Run,
    FixRun,
    FixReport,
    FixResult,
    FixRounds,
    BuiltInFix,
    PlannedCheck,
    CheckSession,
    CommandLaunch,
    FixerPlannedCheck,
} from '#cli/types/engine.ts';

function findFixFailure(planned: PlannedCheck, result: SpawnResult): string | undefined {
    const { check } = planned;
    if (!isReportedCrash(check, planned.tool, result) && (result.code === 0 || check.exit_codes !== undefined))
        return undefined;
    const detail = [result.stderr.trim(), result.stdout.trim()].filter((text) => text !== '').join('\n');
    if (detail !== '') return detail;
    const exitText = result.signal === undefined ? `exit ${String(result.code)}` : `stopped by ${result.signal}`;
    return `${planned.tool?.name ?? planned.check.id} failed (${exitText})`;
}

async function runFixCommands(session: CheckSession, planned: PlannedCheck, setup: CommandLaunch): Promise<FixRun> {
    const paths = [...new Set([...planned.files.map((file) => file.path), ...planned.triggerPaths])];
    const before = readContents(setup.root, paths);
    let note: string | undefined;
    for (const command of setup.commandLines) {
        const { result, failure } = await runPooledToolProcess(session, command.commandArguments, {
            cwd: setup.cwd,
            env: setup.env,
            name: planned.check.id,
        });
        if (failure?.status === 'canceled') break;
        note = failure?.note ?? findFixFailure(planned, result);
        if (note !== undefined) break;
    }
    const contents = readContents(setup.root, paths);
    return { result: buildFixResult(session, planned, listChangedPaths(before, contents), note), contents };
}

function mergeFixResults(first: FixResult | undefined, next: FixResult): FixResult {
    if (first === undefined) return next;
    const changed = [...new Set([...first.changed, ...next.changed])];
    if (next.status === 'failed' || next.status === 'canceled') return { ...next, changed };
    return { check: next.check, status: changed.length === 0 ? next.status : 'changed', changed };
}

async function runFixTool(
    session: CheckSession,
    planned: PlannedCheck,
    { command, tool, root }: { command: string[]; tool: Tool; root: string },
): Promise<FixRun> {
    const selected = { ...planned, tool };
    const setup = await prepareCommandLaunch(session, selected, { tool, command, root });
    if ('status' in setup)
        return { result: { check: planned.check.id, status: 'failed', changed: [], note: setup.note } };
    using launch = setup;
    const run = await runFixCommands(session, selected, launch);
    if (launch.root === root) return run;
    const files = openFiles(root);
    const corrected = openFiles(launch.root);
    for (const path of run.result.changed) {
        const value = corrected.read(path);
        if (value === undefined) files.deleteFile(path);
        else files.write(path, value);
    }
    return run;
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

async function runFixer(session: CheckSession, planned: FixerPlannedCheck): Promise<FixRun> {
    const idle = findIdleFix(session, planned);
    if (idle !== undefined) return { result: idle };
    const command = planned.check.fix;
    const [name] = command;
    const tool: Tool =
        planned.tool?.name === name
            ? planned.tool
            : (findTool(readConfigurations().values(), name) ?? {
                  name,
                  kind: 'program',
                  system: true,
                  installers: {},
              });
    if (planned.fixCommand === undefined) return runFixTool(session, planned, { command, tool, root: session.root });
    return planned.fixCommand(session, planned, (root) => runFixTool(session, planned, { command, tool, root }));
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
        if (!(error instanceof GspotError)) throw error;
        return { check, status: 'failed', changed: [], note: error.message };
    }
}

async function runBuiltInFixes(
    session: CheckSession,
    plannedChecks: PlannedCheck[],
    codes: Run['codes'],
): Promise<FixResult[]> {
    const results: FixResult[] = [];
    for (const check of plannedChecks) {
        const fix = codes.get(check.check.id)?.fix;
        if (fix !== undefined) results.push(await runBuiltInFix(session, check, fix));
    }
    return results;
}

function listChangedPaths(before: PathBytes, after: PathBytes): string[] {
    return before
        .keys()
        .filter((path) => {
            const was = before.get(path);
            const now = after.get(path);
            return was === undefined || now === undefined ? was !== now : !was.equals(now);
        })
        .toArray();
}

function listPendingFixes({
    checks,
    results,
    fixedContents,
    after,
}: {
    checks: FixerPlannedCheck[];
    results: Map<number, FixResult>;
    fixedContents: Map<number, PathBytes>;
    after: PathBytes;
}): Array<{ check: FixerPlannedCheck; index: number }> {
    return checks.flatMap((check, index) => {
        const status = results.get(index)?.status;
        if (status !== 'changed' && status !== 'unchanged') return [];
        const changed = new Set(listChangedPaths(getRequired(fixedContents, index, 'fixed contents'), after));
        const files = check.files.filter((file) => changed.has(file.path) && after.get(file.path) !== undefined);
        return files.length === 0 ? [] : [{ check: { ...check, files, triggerPaths: [] }, index }];
    });
}

async function runFixerRounds(session: CheckSession, checks: FixerPlannedCheck[], paths: string[]): Promise<FixRounds> {
    const results = new Map<number, FixResult>();
    const before = readContents(session.root, paths);
    let after: PathBytes = new Map();
    const fixedContents = new Map<number, PathBytes>();
    let pending = checks.map((check, index) => ({ check, index }));
    for (let round = 0; round < FIX_ROUNDS && pending.length > 0; round += 1) {
        const groups = Map.groupBy(pending, ({ check }) => check.check.id).values();
        for (const group of groups) {
            const fixed = await Promise.all(
                group.map(async ({ check, index }) => ({ index, run: await runFixer(session, check) })),
            );
            for (const { index, run } of fixed) {
                results.set(index, mergeFixResults(results.get(index), run.result));
                // A rerun reads only the files that changed, so the other files keep the bytes of the fixer's last run.
                fixedContents.set(index, new Map([...(fixedContents.get(index) ?? []), ...(run.contents ?? [])]));
            }
        }
        after = readContents(session.root, paths);
        pending = listPendingFixes({ checks, results, fixedContents, after });
    }
    return { results: results.values().toArray(), before, after };
}

async function isBrokenByFix(file: TrackedFile, before: PathBytes, after: PathBytes): Promise<boolean> {
    const grammar = detectGrammar(file);
    if (grammar === undefined) return false;
    const previous = before.get(file.path);
    const fixed = after.get(file.path);
    if (previous === undefined || fixed === undefined) return false;
    using previousTree = await parseSource(grammar, previous.toString('utf8'));
    if (previousTree.rootNode.hasError) return false;
    using fixedTree = await parseSource(grammar, fixed.toString('utf8'));
    return fixedTree.rootNode.hasError;
}

async function listBrokenFiles(changed: TrackedFile[], before: PathBytes, after: PathBytes): Promise<string[]> {
    const broken = await Promise.all(changed.map((file) => isBrokenByFix(file, before, after)));
    return changed.filter((_, index) => broken[index] === true).map(({ path }) => path);
}

function restoreBrokenFiles(root: string, broken: string[], rounds: FixRounds): void {
    const files = openFiles(root);
    for (const path of broken) {
        const now = files.read(path);
        if (now !== undefined) files.write(path, { ...now, bytes: getRequired(rounds.before, path, 'file contents') });
    }
}

function buildFixResult(session: CheckSession, planned: PlannedCheck, changed: string[], note?: string): FixResult {
    const check = planned.check.id;
    if (session.cancelSignal?.aborted === true)
        return { check, changed, status: 'canceled', note: note ?? FIX_CANCELED_MESSAGE };
    if (note !== undefined) return { check, changed, status: 'failed', note };
    return { check, changed, status: changed.length === 0 ? 'unchanged' : 'changed' };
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
    const written = await runBuiltInFixes(session, plannedChecks, codes);
    const fixable = plannedChecks.filter((check): check is FixerPlannedCheck => check.check.fix !== undefined);
    const conflicted = listConflictedPaths(session.root, [
        ...new Set(
            fixable.flatMap((check) => [...new Set([...check.files.map((file) => file.path), ...check.triggerPaths])]),
        ),
    ]);
    const checks = fixable.map((check) => ({
        ...check,
        fixCommand: codes.get(check.check.id)?.fixCommand,
        files: check.files.filter((file) => !conflicted.includes(file.path)),
        triggerPaths: check.triggerPaths.filter((path) => !conflicted.includes(path)),
    }));
    const paths = [
        ...new Set(
            checks.flatMap((check) => [...new Set([...check.files.map((file) => file.path), ...check.triggerPaths])]),
        ),
    ].toSorted((a, b) => compareText(a, b));
    const rounds = await runFixerRounds(session, checks, paths);
    const { before, after, results } = rounds;
    const changed = listChangedPaths(before, after);
    const tracked = new Map(session.repository.files.map((file) => [file.path, file]));
    const changedFiles = changed.flatMap((path) => tracked.get(path) ?? []);
    const broken = await listBrokenFiles(changedFiles, before, after);
    restoreBrokenFiles(session.root, broken, rounds);
    return {
        results: [...written, ...results],
        changed: [
            ...new Set([
                ...written.flatMap((result) => result.changed),
                ...changed.filter((path) => !broken.includes(path)),
            ]),
        ],
        broken,
        conflicted,
    };
}
