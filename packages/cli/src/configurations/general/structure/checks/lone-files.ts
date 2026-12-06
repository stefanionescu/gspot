import type { Session } from '#cli/types/tools.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import { listSourceConfigurations } from '#cli/manifests/select.ts';
import { LONE_FILE_RULE } from '#cli/config/configurations/structure.ts';
import type { CheckCode, PlannedCheck, CheckFinding } from '#cli/types/engine.ts';
import { DECLARATION_EXTENSIONS, INSTALLED_DEPENDENCY_FOLDERS } from '#cli/config/system.ts';
import { buildFolderTree } from '#cli/configurations/general/structure/checks/folder-tree.ts';

function checkLoneFiles(_session: Session, planned: PlannedCheck): CheckFinding[] {
    const files = planned.files.filter((file) => file.kind === 'source' && !file.tags.includes('markdown'));
    const tree = buildFolderTree(planned.files);
    const extensions = listSourceConfigurations(planned.scope.configurations).flatMap(
        (configuration) => configuration.files.extensions,
    );
    const isRouteFile = buildPathMatcher(
        planned.scope.configurations.flatMap((configuration) => configuration.route_files),
    );
    const checked = new Set(
        files.map((file) => {
            const slash = file.path.lastIndexOf('/');
            return slash === -1 ? '' : file.path.slice(0, slash);
        }),
    );
    return [...checked]
        .filter(
            (folder) =>
                folder !== '' && !folder.split('/').some((segment) => INSTALLED_DEPENDENCY_FOLDERS.has(segment)),
        )
        .flatMap((folder) => {
            const children = tree.get(folder) ?? [];
            if (children.some((child) => child.kind === 'folder')) return [];
            const siblings = children.filter((child) =>
                DECLARATION_EXTENSIONS.every((extension) => !child.name.endsWith(extension)),
            );
            const [only] = siblings;
            if (
                only === undefined ||
                siblings.length !== 1 ||
                extensions.every((extension) => !only.name.endsWith(extension)) ||
                isRouteFile(only.name)
            )
                return [];
            return [
                {
                    file: `${folder}/${only.name}`,
                    line: 1,
                    rule: LONE_FILE_RULE,
                    message: `The folder ${folder}/ holds only ${only.name}.`,
                },
            ];
        });
}

export const STRUCTURE_LONE_FILES_CHECKS: Readonly<Record<string, CheckCode>> = {
    'structure/lone-files': { check: checkLoneFiles },
};
