import { isInFolder } from '#cli/system/paths.ts';
import type { Session } from '#cli/types/tools.ts';
import { GSPOT_FOLDER } from '#cli/config/system.ts';
import { compareText } from '#cli/system/text/order.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { listOwnedConfigs } from '#cli/generation/configs/owned.ts';
import type { ConfigFile, ConfigTargets } from '#cli/types/manifests.ts';
import { GITHUB_WORKFLOW, GITLAB_WORKFLOW } from '#cli/config/generation/builders.ts';
import { listPointerPaths, isPointerInherited } from '#cli/generation/configs/pointers.ts';

/**
List the place where gspot writes a config from a source, when that place is outside the gspot folder.
*/
function listOutsideTargets(config: ConfigFile): string[] {
    if (config.source === undefined || isInFolder(config.path, GSPOT_FOLDER)) return [];
    return [config.path];
}

export function listOwnablePaths(session: Session): Set<string> {
    const configs = session.scopes.flatMap((scope) =>
        readConfigurations()
            .values()
            .flatMap((configuration) =>
                configuration.configs.map((config) => ({
                    owner: { session, scope, configuration },
                    config,
                })),
            )
            .toArray(),
    );
    const paths = configs.flatMap(({ owner, config }) => [
        ...listOutsideTargets(config),
        ...listPointerPaths(owner, config),
    ]);
    return new Set([GITHUB_WORKFLOW, GITLAB_WORKFLOW, ...paths]);
}

/**
List the configs and pointer files that gspot writes outside its folder, without the CI workflow.
*/
export function listWrittenPaths(session: Session, generated: Pick<ConfigTargets, 'targets'>): string[] {
    const paths = listOwnedConfigs(session).flatMap((owned) => {
        const { config, owner } = owned;
        return [
            ...listOutsideTargets(config),
            ...(isPointerInherited(owned, generated) ? [] : listPointerPaths(owner, config)),
        ];
    });
    return [...new Set(paths)].toSorted(compareText);
}
