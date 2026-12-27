import type { Session } from '#cli/types/tools.ts';
import { setImmediate } from 'node:timers/promises';
import { runFixers } from '#cli/engine/run/fixes.ts';
import { openSession } from '#cli/engine/session.ts';
import { buildRunReport } from '#cli/engine/run/report.ts';
import { countCheckedFiles } from '#cli/engine/plan/files.ts';
import { CheckStop, GspotError } from '#cli/system/errors.ts';
import { holdCopyFolder } from '#cli/engine/copies/folders.ts';
import { runCommandCheck } from '#cli/engine/run/tool-runs/check.ts';
import { planChecks, buildCheckState } from '#cli/engine/plan/checks.ts';
import { finishResult, addStaleIgnoreFindings } from '#cli/engine/results.ts';
import { rewriteProgress, formatUnexpectedError } from '#cli/system/terminal.ts';
import { PASSED_RESULT, CANCELED_CHECK_NOTE, PROGRESS_INTERVAL_MILLISECONDS } from '#cli/config/engine.ts';
import { findMissingDocker, findMissingEnvironment, findMissingDependencies } from '#cli/engine/run/prerequisites.ts';

import type {
    Run,
    CheckCode,
    RunResult,
    RunOptions,
    CheckResult,
    PlannedCheck,
    BuiltInCheck,
    CheckSession,
    PlanAfterFixes,
    CheckRunOptions,
    PrerequisiteFailure,
} from '#cli/types/engine.ts';

async function findPrerequisiteFailure(
    session: CheckSession,
    planned: PlannedCheck,
): Promise<PrerequisiteFailure | undefined> {
    if (session.cancelSignal?.aborted === true) return { status: 'canceled', note: CANCELED_CHECK_NOTE };
    return (
        findMissingEnvironment(session, planned) ??
        findMissingDependencies(session, planned) ??
        (await findMissingDocker(session, planned))
    );
}

function buildErrorResult(
    name: string,
    error: unknown,
    { isVerbose }: { isVerbose: boolean },
): Pick<CheckResult, 'status' | 'missing' | 'note' | 'cause' | 'stack'> {
    if (error instanceof CheckStop)
        return {
            status: error.status,
            missing: error.missing,
            ...(error.status === 'skipped' && { cause: error.skipCause ?? 'condition' }),
            note: error.message,
        };
    if (error instanceof GspotError) return { status: 'error', note: error.message };
    return {
        status: 'error',
        note: formatUnexpectedError(name),
        ...(isVerbose && { stack: error instanceof Error ? (error.stack ?? error.message) : String(error) }),
    };
}

async function runPlannedCheck(run: Run, planned: PlannedCheck, active: readonly PlannedCheck[]): Promise<CheckResult> {
    const { session } = run;
    const started = performance.now();
    let failure:
        PrerequisiteFailure | Pick<CheckResult, 'status' | 'note' | 'cause' | 'stack' | 'duration'> | undefined;
    try {
        failure = await findPrerequisiteFailure(session, planned);
        if (failure === undefined)
            return await runCheckCode(session, planned, run.codes.get(planned.check.id), {
                active,
                verbose: run.options.verbose,
            });
    } catch (error) {
        failure = {
            duration: Math.round(performance.now() - started),
            ...(session.cancelSignal?.aborted === true
                ? { status: 'canceled', note: CANCELED_CHECK_NOTE }
                : buildErrorResult(planned.check.id, error, { isVerbose: run.options.verbose === true })),
        };
    }
    return {
        check: planned.check.id,
        scope: planned.scope.path,
        ...PASSED_RESULT,
        fileCount: countCheckedFiles(planned),
        ...failure,
    };
}

async function runActiveChecks(run: Run, plannedChecks: PlannedCheck[]): Promise<CheckResult[]> {
    // Built-in checks hold the main thread, so they wait one turn of the event loop and the tools start first.
    const toolsStarted = setImmediate();
    const settled = await Promise.allSettled(
        plannedChecks.map(async (planned) => {
            if (run.codes.get(planned.check.id)?.check !== undefined) await toolsStarted;
            const result = finishResult(run, planned, await runPlannedCheck(run, planned, plannedChecks));
            run.progress.unfinished.delete(planned);
            run.options.onProgress?.({
                kind: 'finished',
                check: result.check,
                scope: result.scope,
                duration: result.duration,
                finished: ++run.progress.finished,
                total: run.progress.total,
                comparison: run.comparison,
            });
            return result;
        }),
    );
    return settled.map((result) => {
        if (result.status === 'rejected') throw result.reason;
        return result.value;
    });
}

async function runEveryActiveCheck(run: Run, plannedChecks: PlannedCheck[]): Promise<CheckResult[]> {
    const { progress, options } = run;
    const started = performance.now();
    const ticker = setInterval(() => {
        options.onProgress?.({
            kind: 'running',
            running: [...progress.unfinished].map(({ check, scope }) => ({ check: check.id, scope: scope.path })),
            elapsed: performance.now() - started,
            finished: progress.finished,
            total: progress.total,
            comparison: run.comparison,
        });
    }, PROGRESS_INTERVAL_MILLISECONDS);
    try {
        return await runActiveChecks(run, plannedChecks);
    } finally {
        clearInterval(ticker);
        rewriteProgress('');
    }
}

async function planAfterFixes(session: CheckSession, options: Run['options']): Promise<PlanAfterFixes> {
    const plannedChecks = planChecks(session, options);
    const codes = new Map(plannedChecks.map(({ check }) => [check.id, options.selectCheckCode(check)]));
    if (!options.fix) return { session, plannedChecks, codes, fixes: undefined };
    const fixes = await runFixers(session, plannedChecks, codes);
    const fixed = {
        ...(await openSession(session.root, {
            workTree: session.workTree,
            toolCache: session.toolCache,
            resources: session.resources,
            cancelSignal: session.cancelSignal,
        })),
        generation: session.generation,
        selection: session.selection,
    };
    return { session: fixed, plannedChecks: planChecks(fixed, options), codes, fixes };
}

async function runBuiltInCheck(
    builtInCheck: BuiltInCheck,
    session: CheckSession,
    planned: PlannedCheck,
    options: CheckRunOptions,
): Promise<CheckResult> {
    const started = performance.now();
    const result = await builtInCheck(session, planned, options);
    const findings = (Array.isArray(result) ? result : result.findings).map((finding) => ({
        ...finding,
        check: planned.check.id,
        fixable: finding.fixable === true,
    }));
    const files = Array.isArray(result) ? undefined : [...new Set(result.files)];
    return {
        check: planned.check.id,
        scope: planned.scope.path,
        status: findings.length > 0 ? 'failed' : 'passed',
        fileCount: files === undefined ? countCheckedFiles(planned) : files.length,
        duration: Math.round(performance.now() - started),
        findings,
        ...(files !== undefined && { files }),
        ...(!Array.isArray(result) && result.notes !== undefined && { reportNotes: result.notes }),
    };
}

async function runPlannedChecks(plan: PlanAfterFixes, options: Run['options'], started: Date): Promise<RunResult> {
    const { session, plannedChecks, codes, fixes } = plan;
    const { selection } = options;
    const comparison =
        selection?.reference === undefined || selection.content === 'message'
            ? null
            : { content: selection.content, reference: selection.reference };
    const active = plannedChecks.filter((planned) => buildCheckState(planned, selection).status === 'on');
    const run: Run = {
        session,
        options,
        comparison,
        codes,
        progress: { finished: 0, total: active.length, unfinished: new Set(active) },
        hidingIgnores: new Set(),
    };
    const results = addStaleIgnoreFindings(run, active, await runEveryActiveCheck(run, active));
    const report = buildRunReport({
        session,
        options,
        comparison,
        started,
        plannedChecks,
        active,
        results,
        fixes,
        codes,
    });
    return fixes === undefined ? { report } : { report, fixes };
}

/**
Run the checks of a session, after their fixes when the options ask for them. The run fills each option that the caller
leaves out as `gspot check` does at the root of the working tree.
*/
export async function runCheckPlan(session: Session, options: RunOptions): Promise<RunResult> {
    using _copies = holdCopyFolder(session.root);
    const started = options.started ?? new Date();
    const filled: Run['options'] = {
        ...options,
        stage: options.stage ?? 'all',
        fix: options.fix ?? false,
        cwd: options.cwd ?? session.workTree,
        pathArguments: options.pathArguments ?? [],
    };
    const plan = await planAfterFixes(
        { ...session, generation: options.generation, selection: options.selection },
        filled,
    );
    return await runPlannedChecks(plan, filled, started);
}

export async function runCheckCode(
    session: CheckSession,
    planned: PlannedCheck,
    code: CheckCode | undefined,
    options: CheckRunOptions,
): Promise<CheckResult> {
    if (code?.check !== undefined) return runBuiltInCheck(code.check, session, planned, options);
    if (code?.run === undefined) return runCommandCheck(session, planned, options);
    const { configuration } = planned;
    // Only a [[command_check]] has no configuration.
    if (configuration === undefined) throw new Error(`${planned.check.id} has check code but no configuration.`);
    return code.run(session, { ...planned, configuration }, options);
}
