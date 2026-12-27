import type { Session } from '#cli/types/tools.ts';
import { getRequired } from '#cli/system/tables.ts';
import type { Check } from '#cli/types/manifests.ts';
import { CHECK_STAGES } from '#cli/config/manifests.ts';
import cliPackage from '#cli-package' with { type: 'json' };
import { formatExplainCommand } from '#cli/engine/rules.ts';
import { buildCheckState } from '#cli/engine/plan/checks.ts';
import { countCheckedFiles } from '#cli/engine/plan/files.ts';
import { EXIT_ERROR, EXIT_FINDINGS } from '#cli/config/system.ts';
import { listUnparsedDependencyFiles } from '#cli/repository/projects/dependencies.ts';
import { PASSED_RESULT, FAILED_STATUSES, NO_FILES_MESSAGE, INCOMPLETE_STATUSES } from '#cli/config/engine.ts';
import type { CheckCode, FixReport, RunReport, CheckResult, FinishedRun, StageFilter } from '#cli/types/engine.ts';

function listFailedChecks(results: CheckResult[], fixes: FixReport | undefined): string[] {
    const checks = results.filter((result) => FAILED_STATUSES.has(result.status)).map((result) => result.check);
    const failedFixers = (fixes?.results ?? []).flatMap((result) => (result.status === 'failed' ? [result.check] : []));
    return [...new Set([...checks, ...failedFixers])];
}

function isIncomplete(session: Session, results: CheckResult[], fixes: FixReport | undefined): boolean {
    return (
        session.cancelSignal?.aborted === true ||
        results.some((result) => INCOMPLETE_STATUSES.has(result.status)) ||
        (fixes !== undefined && fixes.broken.length > 0) ||
        fixes?.results.some((result) => result.status === 'failed') === true
    );
}

function addFindingExplanations(
    result: CheckResult,
    { check, code }: { check: Check; code: CheckCode | undefined },
): CheckResult {
    const { help } = check;
    const findings = result.findings.map(({ help: own, ...finding }) => ({
        ...finding,
        explain: formatExplainCommand(finding, check, code),
        ...(own !== undefined && own !== help && { help: own }),
    }));
    return { ...result, ...(findings.length > 0 && { help }), findings };
}

export function buildEmptyRunReport(stage: StageFilter, started: Date, notes: string[]): RunReport {
    const stages = stage === 'all' ? CHECK_STAGES : [stage];
    const duration = Date.now() - started.getTime();
    return {
        version: cliPackage.version,
        notes,
        comparison: null,
        fixes: null,
        stages,
        started: started.toISOString(),
        duration,
        checks: [],
        skippedCount: {},
        ignores: [],
        unstagedChanges: 0,
        partial: true,
        failed: [],
        exitCode: 0,
    };
}

export function buildRunReport(run: FinishedRun): RunReport {
    const { session, options, comparison, started, plannedChecks, results: ran, fixes, codes } = run;
    const results = new Map(run.active.map((check, index) => [check, ran[index]]));
    const checks = plannedChecks.map((check) => {
        const state = buildCheckState(check, options.selection);
        let result: CheckResult;
        if (state.status === 'on') result = getRequired(results, check, 'check result');
        else {
            const base: CheckResult = {
                check: check.check.id,
                scope: check.scope.path,
                ...PASSED_RESULT,
                fileCount: countCheckedFiles(check),
            };
            result = { ...base, ...state, note: check.skip?.note ?? NO_FILES_MESSAGE };
        }
        return addFindingExplanations(result, { check: check.check, code: codes.get(check.check.id) });
    });
    const ranChecks = new Set(checks.filter(({ status }) => status !== 'skipped').map(({ check }) => check));
    // Only a skipped row carries a cause: the plan gives it, or the check code that stopped as skipped.
    const skipped = Map.groupBy(
        new Map(
            checks.flatMap(({ check, cause }) =>
                cause === undefined || ranChecks.has(check) ? [] : [[check, cause] as const],
            ),
        ).values(),
        (cause) => cause,
    );
    const failed = listFailedChecks(checks, fixes);
    let code = failed.length > 0 ? EXIT_FINDINGS : 0;
    if (isIncomplete(session, ran, fixes)) code = EXIT_ERROR;
    const notes = [
        ...listUnparsedDependencyFiles(session.repository.files, session.repository.dependencyFiles).map(
            (path) => `${path} does not parse, so gspot read no dependencies from it.`,
        ),
        ...checks.flatMap(({ reportNotes }) => reportNotes ?? []),
    ];
    return {
        ...buildEmptyRunReport(options.stage, started, notes),
        comparison,
        fixes: fixes ?? null,
        checks: checks
            .filter(({ cause }) => options.verbose === true || cause !== 'no-files')
            .map(({ reportNotes: _notes, span: _span, command, ...check }) => ({
                ...check,
                ...(options.verbose === true && command !== undefined && { command }),
            })),
        skippedCount: Object.fromEntries([...skipped].map(([cause, group]) => [cause, group.length])),
        ignores: session.settings.ignore,
        unstagedChanges: options.selection?.unstagedChanges ?? 0,
        partial: options.selection?.paths !== undefined || options.paths !== undefined,
        failed,
        exitCode: code,
    };
}
