import { isDeepStrictEqual } from 'node:util';
import { sep, posix, relative } from 'node:path';
import { getRequired } from '#cli/system/maps.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { compareText } from '#cli/system/text/order.ts';
import { tryParseFile } from '#cli/parsers/validation.ts';
import { listCheckTools } from '#cli/engine/plan/tools.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { listEnclosingFolders } from '#cli/system/paths.ts';
import type { ManagedKeys } from '#cli/types/repository.ts';
import { parseJsonFile } from '#cli/parsers/formats/json.ts';
import { PACKAGE_JSON } from '#cli/config/parsers/projects.ts';
import { GLOB_SPECIAL_CHARACTERS } from '#cli/config/system.ts';
import { formatHeader } from '#cli/generation/builders/header.ts';
import type { Session, GeneratedFile } from '#cli/types/tools.ts';
import type { Config, ConfigTargets } from '#cli/types/manifests.ts';
import { listSelectedFiles } from '#cli/repository/files/selection.ts';
import type { ConfigOwner } from '#cli/types/configurations/shared.ts';
import { getPointerPath, getConfigTarget } from '#cli/manifests/configs.ts';
import type { OwnedConfig, PlannedPointerField } from '#cli/types/generation.ts';
import { selectScopePath, listNestedScopePaths } from '#cli/repository/scopes.ts';
import { TARGET_PLACEHOLDER, OVERRIDES_PLACEHOLDER, TARGET_MODULE_PLACEHOLDER } from '#cli/config/generation/files.ts';

function fillTarget(body: string, pointerPath: string, targetPath: string): string {
    const systemRelativePath = relative(posix.dirname(pointerPath), targetPath);
    const relativePath = sep === '/' ? systemRelativePath : systemRelativePath.split(sep).join('/');
    const target = relativePath.startsWith('../') ? relativePath : `./${relativePath}`;
    return body.replaceAll(TARGET_PLACEHOLDER, (placeholder) => {
        if (placeholder === TARGET_MODULE_PLACEHOLDER) {
            return JSON.stringify(
                target
                    .split('/')
                    .map((segment) => encodeURIComponent(segment))
                    .join('/'),
            );
        }
        return JSON.stringify(target);
    });
}

function buildPointerLocation(
    file: Config,
    target: string,
    scopePath: string,
    scopes: PlannedPointerField['scopes'],
): { scopePath: string; children: string[]; target: string } {
    const pointerScopePath = file.per_scope ? scopePath : '';
    const children = file.per_scope ? listNestedScopePaths(scopes, pointerScopePath) : [];
    const pointerPath =
        pointerScopePath !== '' && file.pointer?.overrides === true
            ? target
            : (getPointerPath(file, scopePath, '') ?? target);
    return { scopePath: pointerScopePath, children, target: pointerPath };
}

function listPointerFieldTargets({
    scope,
    configuration,
    tool,
    consumed,
    paths,
    configs,
    scopes,
}: PlannedPointerField) {
    return (tool.replace ?? [])
        .filter((replacement) => typeof replacement !== 'string' && replacement.pointer === true)
        .flatMap((replacement) =>
            configuration.configs
                .map((file) => ({ file, target: getConfigTarget(scope.path, file, configs) }))
                .filter(
                    ({ file, target }) =>
                        file.tool.includes(tool.name) && (consumed || !file.per_scope || !paths.has(target)),
                )
                .map(({ file, target }) => ({
                    key: replacement.key,
                    ...buildPointerLocation(file, target, scope.path, scopes),
                })),
        );
}

function listPointerFieldTools(session: Session) {
    return session.scopes.flatMap((scope) => {
        const required = new Set(
            session.configuredChecks
                .filter((planned) => planned.scope.path === scope.path || planned.check.runs === 'once')
                .flatMap((check) => listCheckTools(check)),
        );
        return readConfigurations()
            .values()
            .flatMap((configuration) =>
                configuration.tools.map((tool) => ({ scope, configuration, tool, consumed: required.has(tool.name) })),
            )
            .toArray();
    });
}

/**
List the paths where a config file writes its pointer for a scope: the path that the file classification marks
generated, or, for a pointer with folders, the path in each folder that matches and holds files of the configuration.
*/
export function listPointerPaths(owner: ConfigOwner, config: Config): string[] {
    const { scope, configuration } = owner;
    const { scopes, repository } = owner.session;
    const { pointer } = config;
    const scopePath = scope.path;
    if (pointer?.folders === undefined)
        return [getPointerPath(config, scopePath, '')].filter((path) => path !== undefined);
    const isMatch = buildPathMatcher(pointer.folders);
    const owned = listSelectedFiles(configuration.files, repository.files, { ...scope, path: '' }).filter(
        (file) => selectScopePath(file.path, scopes) === scopePath,
    );
    const folders = new Set(
        owned.flatMap(({ path }) => {
            const slash = path.lastIndexOf('/');
            const folder = listEnclosingFolders(slash === -1 ? '' : path.slice(0, slash)).findLast(
                (enclosing) => enclosing !== '' && isMatch(enclosing),
            );
            if (folder === undefined) return [];
            return [
                scopePath === '' || folder === scopePath || folder.startsWith(`${scopePath}/`) ? folder : scopePath,
            ];
        }),
    );
    return [...folders].map((folder) => `${folder}/${pointer.path}`);
}

export function isPointerInherited(owned: OwnedConfig, generated: Pick<ConfigTargets, 'targets'>): boolean {
    const { config, owner } = owned;
    const files = ['', owner.scope.path].map((scopePath) => generated.targets.get(scopePath)?.get(config.path));
    return config.pointer?.inherit === true && owner.scope.path !== '' && files.every((file) => file === config.path);
}

export function buildPointerFieldEdits(
    session: Session,
    generated: GeneratedFile[],
    configs: PlannedPointerField['configs'],
): ManagedKeys[] {
    const { root, repository, scopes } = session;
    const paths = new Set(generated.map(({ path }) => path));
    const tools = listPointerFieldTools(session);
    const pointerTargets = tools.flatMap((selected) =>
        listPointerFieldTargets({ ...selected, paths, configs, scopes }),
    );
    const pointerFields = new Map(
        pointerTargets.map((row) => [JSON.stringify([row.key, row.scopePath, row.target]), row]),
    );
    if (pointerFields.size === 0) return [];
    const packages = new Set([
        PACKAGE_JSON,
        ...repository.files
            .filter((file) => file.kind === 'source' && posix.basename(file.path) === PACKAGE_JSON)
            .map(({ path }) => path),
    ]);
    const files = openFiles(root);
    const edits: ManagedKeys[] = [];
    for (const path of packages) {
        const source = files.read(path);
        if (source === undefined) continue;
        const document = tryParseFile(() => parseJsonFile(path, source.bytes.toString('utf8')));
        if (document === undefined) continue;
        const keys = pointerFields
            .values()
            .map((row) => {
                const systemRelativePath = relative(posix.dirname(path), row.target);
                const relativePath = sep === '/' ? systemRelativePath : systemRelativePath.split(sep).join('/');
                return { ...row, extends: relativePath.startsWith('../') ? relativePath : `./${relativePath}` };
            })
            .filter(
                (row) =>
                    Object.hasOwn(document, row.key) &&
                    (row.scopePath === '' || path === row.scopePath || path.startsWith(`${row.scopePath}/`)) &&
                    row.children.every((child) => child !== '' && path !== child && !path.startsWith(`${child}/`)) &&
                    (paths.has(row.target) || isDeepStrictEqual(document[row.key], { extends: row.extends })),
            )
            .map((row) => ({
                key: [row.key],
                value: paths.has(row.target) ? { extends: row.extends } : undefined,
            }))
            .toArray();
        if (keys.length > 0) edits.push({ path, keys });
    }
    return edits;
}

/**
Build the pointer files of one generated config file. A pointer file with overrides sits at the root. For the files of each scope,
it extends the config file of that scope. Parents come first, so the config of a nested scope wins.
*/
export function buildPointerFiles(
    owner: ConfigOwner,
    config: Config,
    targets: ReadonlyMap<string, string>,
): GeneratedFile[] {
    const { pointer } = config;
    if (pointer === undefined) return [];
    return listPointerPaths(owner, config).map((path) => {
        const body = fillTarget(pointer.body, path, getRequired(targets, owner.scope.path, 'pointer target')).replace(
            OVERRIDES_PLACEHOLDER,
            () =>
                JSON.stringify(
                    [...targets]
                        .toSorted(([left], [right]) => compareText(left, right))
                        .map(([scopePath, target]) => {
                            const systemRelativePath = relative(posix.dirname(path), target);
                            const relativePath =
                                sep === '/' ? systemRelativePath : systemRelativePath.split(sep).join('/');
                            const moduleSpecifier = relativePath.startsWith('../') ? relativePath : `./${relativePath}`;
                            if (scopePath === '') return { files: ['**'], extends: moduleSpecifier };
                            const escapedScope = scopePath.replaceAll(GLOB_SPECIAL_CHARACTERS, String.raw`\$&`);
                            return { files: [`${escapedScope}/**`], extends: moduleSpecifier };
                        }),
                ),
        );
        return { path, content: `${formatHeader(path, pointer.note === undefined ? [] : [pointer.note])}${body}` };
    });
}
