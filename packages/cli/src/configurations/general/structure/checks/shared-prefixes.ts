import { posix } from 'node:path';
import { getTable } from '#cli/settings/tables.ts';
import type { Session } from '#cli/types/tools.ts';
import { getBaseName, getExtension } from '#cli/system/paths.ts';
import { INSTALLED_DEPENDENCY_FOLDERS } from '#cli/config/system.ts';
import { listTaggedExtensions } from '#cli/repository/files/tags.ts';
import { splitWords } from '#cli/configurations/general/naming/words.ts';
import type { FolderChild } from '#cli/types/configurations/structure.ts';
import type { CheckCode, PlannedCheck, CheckFinding } from '#cli/types/engine.ts';
import { JAVASCRIPT_TAG, TYPESCRIPT_TAG } from '#cli/config/configurations/shared.ts';
import { readNamingSettings } from '#cli/configurations/general/naming/checks/settings.ts';
import { listNamedFiles } from '#cli/configurations/general/naming/checks/source-names.ts';
import { buildFolderTree } from '#cli/configurations/general/structure/checks/folder-tree.ts';

import {
    SPEC_SUFFIX,
    HOOK_FOLDERS,
    TYPE_FILE_CASE,
    COMPANION_SUFFIX,
    INDEX_BASE_NAMES,
    GSPOT_FIXED_NAMES,
    SHARED_PREFIX_RULE,
} from '#cli/config/configurations/structure.ts';

function hasKindSuffix(name: string, kinds: Set<string>): boolean {
    const extension = getExtension(name);
    const isComponentFile = extension.endsWith('x');
    if (isComponentFile || !listTaggedExtensions(JAVASCRIPT_TAG, TYPESCRIPT_TAG).includes(extension)) return false;
    const segments = getBaseName(name).replace(SPEC_SUFFIX, '').split('.');
    const kind = segments.at(-1);
    return segments.length > 1 && kind !== undefined && kinds.has(kind);
}

function buildPrefixGroups(
    children: FolderChild[],
    isGrouped: (child: FolderChild) => boolean,
): Map<string, FolderChild[]> {
    const grouped = children.filter((child) => isGrouped(child));
    return Map.groupBy(grouped, (child) => {
        const name = child.kind === 'folder' ? child.name : getBaseName(child.name);
        return splitWords(name)[0] ?? '';
    });
}

function listTypeNamedFiles(session: Session, planned: PlannedCheck): Set<string> {
    const { limitLookup } = readNamingSettings(session.settings, planned.scope);
    return new Set(
        listNamedFiles(planned)
            .filter(({ language }) =>
                limitLookup(language, 'files').cases.some((name) => name.startsWith(TYPE_FILE_CASE)),
            )
            .map(({ file }) => file.path),
    );
}

/**
List the paths of the code files whose names the check compares: the source files apart from Markdown, outside the Git
hook folders of the scope and the folders of installed dependencies.
*/
function listComparedFiles(planned: PlannedCheck): Set<string> {
    return new Set(
        planned.files
            .filter((file) => file.kind === 'source' && !file.tags.includes('markdown'))
            .map((file) => file.path)
            .filter((path) => {
                const slash = path.lastIndexOf('/');
                const folder = slash === -1 ? '' : path.slice(0, slash);
                return (
                    HOOK_FOLDERS.every((hook) => {
                        const hookFolder = planned.scope.path === '' ? hook : `${planned.scope.path}/${hook}`;
                        return !(hookFolder === '' || folder === hookFolder || folder.startsWith(`${hookFolder}/`));
                    }) && !folder.split('/').some((segment) => INSTALLED_DEPENDENCY_FOLDERS.has(segment))
                );
            }),
    );
}

/**
Reports each prefix that at least `limits.min_shared_prefix_files` siblings in a folder share. gspot fixes the name of
gspot.toml, so it shares no prefix.
*/
function checkSharedPrefixes(session: Session, planned: PlannedCheck): CheckFinding[] {
    const limit = getTable(planned.scope.settings, 'limits').min_shared_prefix_files;
    const prefixes = new Set(
        planned.scope.configurations.flatMap((configuration) => configuration.shared_prefixes.prefixes),
    );
    const kinds = new Set(planned.scope.configurations.flatMap((configuration) => configuration.shared_prefixes.kinds));
    const tree = buildFolderTree(planned.files.filter(({ path }) => !GSPOT_FIXED_NAMES.has(path)));
    const typeNamed = listTypeNamedFiles(session, planned);
    const codeFiles = listComparedFiles(planned);
    const folders = new Set(
        codeFiles.values().map((path) => {
            const slash = path.lastIndexOf('/');
            return slash === -1 ? '' : path.slice(0, slash);
        }),
    );
    return [...folders].flatMap((folder) => {
        const groups = buildPrefixGroups(tree.get(folder) ?? [], (child) =>
            child.kind === 'folder'
                ? !child.name.startsWith('.') &&
                  !child.name.split('/').some((segment) => INSTALLED_DEPENDENCY_FOLDERS.has(segment))
                : !hasKindSuffix(child.name, kinds) &&
                  !INDEX_BASE_NAMES.has(getBaseName(child.name)) &&
                  !typeNamed.has(folder === '' ? child.name : `${folder}/${child.name}`),
        );
        return [...groups].flatMap(([prefix, peers]) => {
            const first = peers.find((peer) => codeFiles.has(folder === '' ? peer.name : `${folder}/${peer.name}`));
            if (
                first === undefined ||
                prefix === '' ||
                prefixes.has(prefix) ||
                posix.basename(folder).toLowerCase() === prefix
            )
                return [];
            const stems = new Set(
                peers.map((peer) =>
                    peer.kind === 'folder' ? `${peer.name}/` : getBaseName(peer.name).replace(COMPANION_SUFFIX, ''),
                ),
            );
            if (stems.size < limit) return [];
            const names = peers.map((peer) => (peer.kind === 'folder' ? `${peer.name}/` : peer.name)).join(', ');
            return [
                {
                    file: folder === '' ? first.name : `${folder}/${first.name}`,
                    line: 1,
                    rule: SHARED_PREFIX_RULE,
                    message: `${names} share the prefix "${prefix}". Group them in a folder named ${prefix} and drop the prefix, or use gspot ignore structure/shared-prefixes with paths and a reason.`,
                },
            ];
        });
    });
}

export const STRUCTURE_SHARED_PREFIXES_CHECKS: Readonly<Record<string, CheckCode>> = {
    'structure/shared-prefixes': { check: checkSharedPrefixes },
};
