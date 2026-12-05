import { remember } from '#cli/system/cache.ts';
import type { Scope } from '#cli/types/settings.ts';
import { listToolNames } from '#cli/manifests/tools.ts';
import { listCheckTools } from '#cli/engine/plan/tools.ts';
import { selectScopePath } from '#cli/repository/scopes.ts';
import type { TrackedFile } from '#cli/types/repository.ts';
import { listCheckedFiles } from '#cli/engine/plan/files.ts';
import type { Session, ScopeCheck } from '#cli/types/tools.ts';
import type { Config, Configuration } from '#cli/types/manifests.ts';
import type { UsedNames, OwnedConfig } from '#cli/types/generation.ts';

const OWNED_CONFIGS = Symbol('owned configs');

function isConfigWritten(session: Session, file: Config, usedNames: UsedNames): boolean {
    if (file.level === 'all' && session.settings.level !== 'all') return false;
    const constraints = [
        [file.tool, usedNames.tools],
        [file.check, usedNames.checks],
    ] as const;
    return constraints.every(([names, available]) => names.length === 0 || names.some((name) => available.has(name)));
}

/**
Tell whether a check of the scope that the config serves reads a file of the scope: a check of the config's
configuration, or a check that runs one of its tools.
*/
function hasCheckedFiles(
    file: Config,
    configuration: Configuration,
    {
        scope,
        checks,
        ownFiles,
    }: { scope: Scope; checks: Array<{ planned: ScopeCheck; tools: string[] }>; ownFiles: TrackedFile[] },
): boolean {
    return checks.some(
        ({ planned, tools }) =>
            (planned.configuration?.name === configuration.name || tools.some((tool) => file.tool.includes(tool))) &&
            listCheckedFiles({ ...planned, scope, files: ownFiles, children: [] }).length > 0,
    );
}

function listScopeConfigs(
    session: Session,
    scope: Scope,
    { usedNames, ownFiles }: { usedNames: UsedNames; ownFiles: TrackedFile[] },
): OwnedConfig[] {
    const checks = selectScopeChecks(session, scope.path).map((planned) => ({
        planned,
        tools: listCheckTools(planned),
    }));
    const used = {
        tools: new Set(checks.flatMap(({ tools }) => tools)),
        checks: new Set(checks.map(({ planned }) => planned.check.id)),
    };
    return scope.configurations.flatMap((configuration) =>
        configuration.configs
            .filter((file) => isConfigWritten(session, file, file.per_scope ? used : usedNames))
            .filter(
                (file) =>
                    !file.per_scope ||
                    scope.path === '' ||
                    hasCheckedFiles(file, configuration, { scope, checks, ownFiles }),
            )
            .map((config) => ({
                config,
                owner: { session, scope, configuration },
            })),
    );
}

/**
List the checks that run for a scope: its own, and the ones that run once for the whole repository.
*/
export function selectScopeChecks(session: Pick<Session, 'configuredChecks'>, scopePath: string): ScopeCheck[] {
    return session.configuredChecks.filter(
        (planned) => planned.scope.path === scopePath || planned.check.runs === 'once',
    );
}

export function listOwnedConfigs(session: Session): OwnedConfig[] {
    return remember(session.cache, OWNED_CONFIGS, session.scopes, () => {
        const usedNames = {
            tools: listToolNames(session.toolConfigurations),
            checks: new Set(session.configuredChecks.map((planned) => planned.check.id)),
        };
        const filesByScope = Map.groupBy(session.repository.files, (file) =>
            selectScopePath(file.path, session.scopes),
        );
        return session.scopes.flatMap((scope) =>
            listScopeConfigs(session, scope, { usedNames, ownFiles: filesByScope.get(scope.path) ?? [] }),
        );
    });
}
