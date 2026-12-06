import type { Session } from '#cli/types/tools.ts';
import { compareText } from '#cli/system/text/order.ts';
import { listEnclosingFolders } from '#cli/system/paths.ts';
import { listSourceConfigurations } from '#cli/manifests/select.ts';
import { INSTALLED_DEPENDENCY_FOLDERS } from '#cli/config/system.ts';
import type { CheckCode, PlannedCheck, CheckFinding } from '#cli/types/engine.ts';
import { PASS_THROUGH_FOLDER_RULE } from '#cli/config/configurations/structure.ts';
import { buildFolderTree } from '#cli/configurations/general/structure/checks/folder-tree.ts';

function checkPassThroughFolders(session: Session, planned: PlannedCheck): CheckFinding[] {
    const extensions = listSourceConfigurations(planned.scope.configurations).flatMap(
        (configuration) => configuration.files.extensions,
    );
    const code = planned.files
        .filter((file) => file.kind === 'source' && !file.tags.includes('markdown'))
        .filter((file) => extensions.some((extension) => file.path.endsWith(extension)));
    const tree = buildFolderTree(session.repository.files);
    const scopePath = planned.scope.path;
    const folders = new Set(
        code.flatMap((file) => {
            const slash = file.path.lastIndexOf('/');
            return listEnclosingFolders(slash === -1 ? '' : file.path.slice(0, slash));
        }),
    );
    return [...folders]
        .filter((folder) => folder !== scopePath && (scopePath === '' || folder.startsWith(`${scopePath}/`)))
        .filter((folder) => !folder.split('/').some((segment) => INSTALLED_DEPENDENCY_FOLDERS.has(segment)))
        .toSorted((left, right) => compareText(left, right))
        .flatMap((folder) => {
            const children = tree.get(folder) ?? [];
            const [only] = children;
            if (children.length !== 1 || only?.kind !== 'folder') return [];
            return [
                {
                    file: folder,
                    rule: PASS_THROUGH_FOLDER_RULE,
                    message: `The folder ${folder}/ holds only the folder ${only.name}/. Remove one of the two levels.`,
                },
            ];
        });
}

export const PASS_THROUGH_FOLDERS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'structure/pass-through-folders': { check: checkPassThroughFolders },
};
