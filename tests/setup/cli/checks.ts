import type { Session } from '#cli/types/tools.ts';
import { openSession } from '#cli/engine/session.ts';
import { findCheck } from '#cli/manifests/checks.ts';
import { planChecks } from '#cli/engine/plan/checks.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { ROOT_LABEL } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { runCheckCode, runCheckPlan } from '#cli/engine/run/checks.ts';
import { selectCheckCode } from '#cli/configurations/check-registry.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import type { Finding, RunResult, RunOptions, PlannedCheck, RunSelection } from '#cli/types/engine.ts';
import { TARGET_SQL, DEPENDENCY_SQL } from '#tests/config/configurations/database/postgres/dependencies.ts';

/**
The run options that every test run of the shipped checks takes, as `gspot check` passes them: the generation of the
files that gspot writes, and the code of each shipped check, which is the generator outputs check for a check without
code of its own that declares outputs.
*/
export const SHIPPED_RUN = {
    generation: CHECK_GENERATION,
    selectCheckCode,
} satisfies Pick<RunOptions, 'generation' | 'selectCheckCode'>;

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

export async function runSandboxCheck(
    root: string,
    checkId: string,
    options: { scope?: string; paths?: string[] } = {},
): Promise<readonly Finding[]> {
    using session = await openSession(root);
    const planned = planSandboxCheck(session, checkId, options);
    const result = await runCheckCode(
        { ...session, generation: CHECK_GENERATION },
        planned,
        SHIPPED_RUN.selectCheckCode(planned.check),
        {},
    );
    // A check that did not run holds no finding, so a test that expects none passes without running it.
    if (result.status !== 'passed' && result.status !== 'failed')
        throw new Error(`${checkId} ended with the status ${result.status}: ${result.note ?? 'no note'}`);
    return result.findings;
}

/**
Run the shipped checks of a sandbox as `gspot check` runs them. A test that passes the root of the sandbox runs them in
a session of its own, which the run closes. A test that changed its session passes the session.
*/
export async function runSandboxChecks(
    sandbox: string | Session,
    options: Omit<RunOptions, keyof typeof SHIPPED_RUN>,
): Promise<RunResult> {
    using opened = new DisposableStack();
    const session = typeof sandbox === 'string' ? opened.use(await openSession(sandbox)) : sandbox;
    return await runCheckPlan(session, { ...SHIPPED_RUN, ...options });
}

export function getBuiltInCheck(
    checkId: string,
    selection?: RunSelection,
): (session: Session, planned: PlannedCheck) => Promise<Finding[]> {
    const shipped = findCheck(checkId, undefined);
    const code = shipped === undefined ? undefined : SHIPPED_RUN.selectCheckCode(shipped.check);
    if (code?.check === undefined) throw new Error(`${checkId} has no built-in check.`);
    return async (session, planned) => {
        if (planned.check.id !== checkId) throw new Error(`Expected a plan for ${checkId}, got ${planned.check.id}.`);
        const result = await runCheckCode({ ...session, generation: CHECK_GENERATION, selection }, planned, code, {});
        return [...result.findings];
    };
}

export async function runMigrationCheck(
    sql: string,
    options: { later?: string; tables?: string } = {},
): Promise<readonly Finding[]> {
    const { later, tables = '' } = options;
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all', tables }),
        [DEPENDENCY_SQL]: sql,
        ...(later !== undefined && { [TARGET_SQL]: later }),
    });
    return await runSandboxCheck(sandbox.path, 'postgres/migration-dependencies');
}
