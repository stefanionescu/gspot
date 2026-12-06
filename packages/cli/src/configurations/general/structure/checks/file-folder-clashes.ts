import { getBaseName } from '#cli/system/paths.ts';
import type { Session } from '#cli/types/tools.ts';
import type { CheckCode, PlannedCheck, CheckFinding } from '#cli/types/engine.ts';
import { buildFolderTree } from '#cli/configurations/general/structure/checks/folder-tree.ts';
import { GSPOT_FIXED_NAMES, FILE_FOLDER_CLASH_RULE } from '#cli/config/configurations/structure.ts';

/**
Reports each file whose name without its extension matches the name of a sibling folder. gspot fixes the name of
gspot.toml, so it clashes with no folder.
*/
function checkFileFolderClashes(_session: Session, planned: PlannedCheck): CheckFinding[] {
    const files = planned.files
        .filter((file) => file.kind === 'source' && !file.tags.includes('markdown'))
        .filter(({ path }) => !GSPOT_FIXED_NAMES.has(path));
    const tree = buildFolderTree(planned.files);
    return files.flatMap((file) => {
        const stem = getBaseName(file.path);
        const slash = file.path.lastIndexOf('/');
        const siblings = tree.get(slash === -1 ? '' : file.path.slice(0, slash)) ?? [];
        if (siblings.every((sibling) => !(sibling.kind === 'folder' && sibling.name === stem))) return [];
        return [
            {
                file: file.path,
                line: 1,
                rule: FILE_FOLDER_CLASH_RULE,
                message: `${file.path} sits beside a folder named ${stem}/, so an import of ./${stem} names both.`,
            },
        ];
    });
}

export const FILE_FOLDER_CLASHES_CHECKS: Readonly<Record<string, CheckCode>> = {
    'structure/file-folder-clashes': { check: checkFileFolderClashes },
};
