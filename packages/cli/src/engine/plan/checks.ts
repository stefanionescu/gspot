import { GspotError } from '#cli/system/errors.ts';
import { ROOT_RUNS } from '#cli/config/manifests.ts';
import type { Check } from '#cli/types/manifests.ts';
import { getRootScope } from '#cli/settings/scopes.ts';
import { findCheckTool } from '#cli/manifests/tools.ts';
import { isRootOnlyCheck } from '#cli/manifests/checks.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import type { Scope, Settings } from '#cli/types/settings.ts';
import { listSecondaryTools } from '#cli/engine/plan/tools.ts';
import type { Session, ScopeCheck } from '#cli/types/tools.ts';
import { listNestedScopePaths } from '#cli/repository/scopes.ts';
import { selectCheckCommand } from '#cli/engine/plan/coverage.ts';
import { SHALLOW_CLONE_HELP } from '#cli/config/repository/revisions.ts';
import { findFirstSkip, findSettingsSkip } from '#cli/engine/plan/skips.ts';
import { isRunElsewhere, isChildLeftOut } from '#cli/engine/plan/test-scopes.ts';
import { getCheckInput, selectCheckFiles, buildPlanInventory } from '#cli/engine/plan/files.ts';
import type { CheckState, PlanOptions, PlannedCheck, RunSelection, ScopePlanContext } from '#cli/types/engine.ts';

function listScopeChecks(settings: Settings, scope: Scope, rootScope: Scope): ScopeCheck[] {
    const isRoot = scope.path === '';
    const atRoot = new Set(rootScope.configurations.map(({ name }) => name));
    const configuredChecks = scope.configurations.flatMap((configuration) =>
        configuration.checks
            .map((check) => ({ scope, check, configuration }))
            .filter(
                (configured) =>
                    isRoot || !atRoot.has(configuration.name) || !isRootOnlyCheck(configuration, configured.check),
            ),
    );
    if (!isRoot) return configuredChecks;
    const own = Object.values(settings.commandChecks).map((commandCheck) => ({ scope, check: commandCheck }));
    return [...configuredChecks, ...own];
}

function planCheck(context: ScopePlanContext, scopeCheck: ScopeCheck): PlannedCheck {
    const { session, scope } = context;
    const { check, configuration } = scopeCheck;
    const rootScope = getRootScope(session.scopes);
    // The tool configurations of the session hold the pins that the tool project installs.
    const tool = findCheckTool([...session.toolConfigurations, ...readConfigurations().values()], check);
    const checkScope = ROOT_RUNS.includes(check.runs) ? rootScope : scope;
    const command = selectCheckCommand({ check, scope: checkScope, configuration });
    const planned: PlannedCheck = {
        scope: checkScope,
        check,
        ...selectCheckFiles(context, scopeCheck),
        configuration,
        tool,
        command,
        secondaryTools: listSecondaryTools(checkScope, check, command),
        children: context.children,
    };
    const skip = findFirstSkip(planned, context);
    return skip === undefined ? planned : { ...planned, skip };
}

function buildNarrowedPaths(options: PlanOptions): Set<string> | undefined {
    const changed = options.selection?.paths;
    if (options.paths === undefined) return changed === undefined ? undefined : new Set(changed);
    return new Set(options.paths.filter((path) => changed === undefined || changed.includes(path)));
}

function skipReplacedChecks(plannedChecks: PlannedCheck[], selection: RunSelection | undefined): PlannedCheck[] {
    const replacers = new Map(
        plannedChecks.flatMap((planned): Array<[string, string]> =>
            planned.check.instead_of === undefined || planned.skip !== undefined || !isActive(planned, selection)
                ? []
                : [[planned.check.instead_of, planned.check.id]],
        ),
    );
    return plannedChecks.map((planned) => {
        const replacer = replacers.get(planned.check.id);
        return replacer === undefined || planned.skip !== undefined
            ? planned
            : { ...planned, skip: { cause: 'replaced', note: `The check ${replacer} runs in its place.` } };
    });
}

function listKeptScopeChecks(
    settings: Settings,
    scopes: Scope[],
    isKept: (scope: Scope, check: Check) => boolean,
): ScopeCheck[] {
    const rootScope = getRootScope(scopes);
    const repositoryRuns = new Set<string>();
    return scopes
        .flatMap((scope) => listScopeChecks(settings, scope, rootScope).filter(({ check }) => isKept(scope, check)))
        .filter(({ check }) => {
            if (!ROOT_RUNS.includes(check.runs)) return true;
            if (repositoryRuns.has(check.id)) return false;
            repositoryRuns.add(check.id);
            return true;
        });
}

function planScopes(session: Session, options: PlanOptions): PlannedCheck[][] {
    const { settings, scopes } = session;
    const narrowedPaths = buildNarrowedPaths(options);
    const inventory = buildPlanInventory(session.repository.files, narrowedPaths, options.selection);
    const { only, skip = [], stage } = options;
    const enumerated = Map.groupBy(
        listKeptScopeChecks(settings, scopes, (_scope, check) => {
            if (skip.includes(check.id) || only?.includes(check.id) === false) return false;
            if (stage === 'any') return true;
            if (check.stage === 'message') return stage === 'message';
            return stage === 'all' ? only !== undefined || check.stage !== 'manual' : stage === check.stage;
        }).filter(({ scope, configuration }) => !isRunElsewhere(session, scope.path, configuration)),
        ({ scope }) => scope.path,
    );
    return scopes.map((scope) => {
        const context: ScopePlanContext = {
            session,
            scope,
            options,
            narrowedPaths,
            children: listNestedScopePaths(scopes, scope.path),
            inventory,
        };
        const plannedChecks = (enumerated.get(scope.path) ?? []).map((configured) =>
            planCheck(
                {
                    ...context,
                    children: context.children.filter((child) =>
                        isChildLeftOut(session, child, configured.configuration),
                    ),
                },
                configured,
            ),
        );
        return options.keepLevelOff === true
            ? plannedChecks
            : plannedChecks.filter(({ skip }) => skip?.cause !== 'level');
    });
}

/**
Tell whether a planned check has something to read in a run: the commit message, pushed commits, or the files and deleted
paths that its plan selects.
*/
export function isActive(planned: PlannedCheck, selection?: RunSelection): boolean {
    const input = getCheckInput(planned.check);
    if (input === 'message') return true;
    if (input === 'history' && (selection?.commits?.length ?? 0) > 0) return true;
    return planned.files.length > 0 || planned.triggerPaths.length > 0;
}

/**
A run that compares commits passes its selection, which starts a check of pushed history.
*/
export function buildCheckState(planned: PlannedCheck | undefined, selection?: RunSelection): CheckState {
    if (planned === undefined) return { status: 'skipped', cause: 'replaced' };
    if (planned.skip !== undefined) return { status: 'skipped', cause: planned.skip.cause };
    return isActive(planned, selection) ? { status: 'on' } : { status: 'skipped', cause: 'no-files' };
}

export function planChecks(session: Session, options: PlanOptions): PlannedCheck[] {
    const plannedChecks = planScopes(session, options).flatMap((scopeChecks) =>
        skipReplacedChecks(scopeChecks, options.selection),
    );
    if (options.selection?.content === 'commit' && options.selection.shallow === true) {
        const historyChecks = plannedChecks.filter(
            (planned) => planned.skip === undefined && planned.check.runs === 'history',
        );
        if (historyChecks.length > 0)
            throw new GspotError(
                'git',
                `Pushed history is incomplete for ${historyChecks.map((planned) => planned.check.id).join(', ')}.${SHALLOW_CLONE_HELP}`,
            );
    }
    return plannedChecks;
}

export function listEnabledChecks(scopes: Scope[], settings: Settings): ScopeCheck[] {
    const rootScope = getRootScope(scopes);
    const configurations = scopes.flatMap((scope) => scope.configurations);
    return listKeptScopeChecks(
        settings,
        scopes,
        (scope, check) => findSettingsSkip(settings, scope, check, scopes) === undefined,
    ).map(({ scope, check, configuration }) => ({
        scope: ROOT_RUNS.includes(check.runs) ? rootScope : scope,
        check,
        configuration,
        tool: findCheckTool(configurations, check),
    }));
}
