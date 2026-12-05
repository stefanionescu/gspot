import type { Session } from '#cli/types/tools.ts';
import { openSession } from '#cli/engine/session.ts';
import { planChecks } from '#cli/engine/plan/checks.ts';
import { buildRunOptions } from '#tests/setup/cli/run.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { readShippedChecks } from '#cli/manifests/checks.ts';
import { ROOT_LABEL } from '#tests/config/setup/programs.ts';
import { selectCheckCode } from '#cli/configurations/registry.ts';
import { runChecks, runCheckCode, buildCheckSession } from '#cli/engine/run/checks.ts';
import type { Finding, RunReport, PlannedCheck, RunSelection } from '#cli/types/engine.ts';

export function planSandboxCheck(
    session: Session,
    checkId: string,
    options: { scope?: string; paths?: string[] } = {},
): PlannedCheck {
    const path = options.scope ?? '';
    const plannedChecks = planChecks(session, {
        stage: 'any',
        only: [checkId],
        paths: options.paths,
        keepLevelOff: true,
    });
    const named = plannedChecks.find(({ scope }) => scope.path === path);
    const selected = options.scope === undefined ? (named ?? plannedChecks[0]) : named;
    if (selected === undefined)
        throw new Error(`The sandbox selects no check called ${checkId} at ${path || ROOT_LABEL}.`);
    return selected;
}

export function planFixer(session: Session, fix: readonly string[]): PlannedCheck {
    const planned = planSandboxCheck(session, 'sandbox/fixer');
    return { ...planned, check: { ...planned.check, fix: [...fix] } };
}

export async function runSandboxCheck(
    root: string,
    checkId: string,
    options: { scope?: string; paths?: string[] } = {},
): Promise<readonly Finding[]> {
    using session = await openSession(root);
    const planned = planSandboxCheck(session, checkId, options);
    const result = await runCheckCode(
        buildCheckSession(session, CHECK_GENERATION),
        planned,
        selectCheckCode(planned.check),
        {},
    );
    // A check that did not run holds no finding, so a test that expects none passes without running it.
    if (result.status !== 'passed' && result.status !== 'failed')
        throw new Error(`${checkId} ended with the status ${result.status}: ${result.note ?? 'no note'}`);
    return result.findings;
}

/**
Run one check at the commit stage on the staged paths. The run is verbose, so its report keeps a check that no staged
path matches.
*/
export async function runCheckAtCommit(root: string, checkId: string, paths: string[]): Promise<RunReport> {
    using session = await openSession(root);
    const { report } = await runChecks(
        session,
        buildRunOptions({ stage: 'commit', only: [checkId], verbose: true, selection: { content: 'index', paths } }),
    );
    return report;
}

export function getBuiltInCheck(
    checkId: string,
    selection?: RunSelection,
): (session: Session, planned: PlannedCheck) => Promise<Finding[]> {
    const check = readShippedChecks().get(checkId)?.check;
    const code = check === undefined ? undefined : selectCheckCode(check);
    if (code?.check === undefined) throw new Error(`${checkId} has no built-in check.`);
    return async (session, planned) => {
        const result = await runCheckCode(buildCheckSession(session, CHECK_GENERATION, selection), planned, code, {});
        return [...result.findings];
    };
}
