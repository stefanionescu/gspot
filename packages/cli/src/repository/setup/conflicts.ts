import picomatch from 'picomatch';
import { posix, extname } from 'node:path';
import { isTable } from '#cli/system/tables.ts';
import { tryParseFile } from '#cli/parsers/validation.ts';
import type { Configuration } from '#cli/types/manifests.ts';
import { findReadableText } from '#cli/system/files/reads.ts';
import { INI_EXTENSIONS } from '#cli/config/parsers/formats.ts';
import { isGspotPath } from '#cli/repository/files/ownership.ts';
import { parseSharedFile } from '#cli/parsers/formats/shared-files.ts';
import { listProjectFolders } from '#cli/repository/detection/scopes.ts';
import { escapeRegExp, buildPathMatcher } from '#cli/system/patterns.ts';
import type { TrackedFile, ConflictingConfig } from '#cli/types/repository.ts';

function listReplacementConflicts(root: string, paths: string[], replacement: ConflictingConfig): ConflictingConfig[] {
    return paths
        .filter((path) => {
            const source = findReadableText(root, path);
            if (source === undefined) return false;
            return (
                (replacement.table === undefined && replacement.key === undefined) ||
                hasToolSection(source, path, replacement)
            );
        })
        .map((path) => ({
            tool: replacement.tool,
            path,
            shared: replacement.shared,
            ...(replacement.table !== undefined && { table: replacement.table }),
            ...(replacement.key !== undefined && { key: replacement.key }),
            ...(replacement.pointer === true && { pointer: true }),
        }));
}

function listConfigurationConflicts(
    root: string,
    configuration: Configuration,
    files: { inventory: Set<string>; projectFolders: Set<string> },
): ConflictingConfig[] {
    const replacements = configuration.tools.flatMap((tool) => [
        ...(tool.replace ?? []).map((path) => ({ tool: tool.name, path, shared: false })),
        ...(tool.replace_key ?? []).map(({ file, ...selector }) => ({
            tool: tool.name,
            path: file,
            shared: true,
            ...selector,
        })),
    ]);
    return replacements.flatMap((replacement) => {
        const isReplacedPath = buildPathMatcher([replacement.path, `**/${replacement.path}`]);
        // A manifest names a config that cascades below the project roots with a leading dot.
        const isCascading = posix.basename(replacement.path).startsWith('.');
        const paths = [...files.inventory].filter(
            (path) => isReplacedPath(path) && (isCascading || files.projectFolders.has(posix.dirname(path))),
        );
        const isRootOnly =
            !picomatch.scan(replacement.path).isGlob &&
            !files.inventory.has(replacement.path) &&
            findReadableText(root, replacement.path) !== undefined;
        return listReplacementConflicts(root, [...paths, ...(isRootOnly ? [replacement.path] : [])], replacement);
    });
}

export function hasToolSection(
    text: string,
    path: string,
    selector: Pick<ConflictingConfig, 'key' | 'table'>,
): boolean {
    const extension = extname(path);
    if (selector.table !== undefined && INI_EXTENSIONS.has(extension)) {
        const header = new RegExp(String.raw`^\s*\[${escapeRegExp(selector.table)}(?::[^\]]+)?\]\s*(?:[#;].*)?$`, 'mu');
        return header.test(text);
    }
    const segments = selector.key === undefined ? (selector.table as string).split('.') : [selector.key];
    let value = tryParseFile(() => parseSharedFile(path, text, extension));
    for (const segment of segments) {
        if (!isTable(value) || !Object.hasOwn(value, segment)) return false;
        value = value[segment];
    }
    return true;
}

/**
A replaced file that is not UTF-8 reads as absent, as a missing file does, and `repository/encoding` reports it.
*/
export function listConflictingConfigs(
    root: string,
    files: TrackedFile[],
    configurations: Iterable<Configuration>,
): ConflictingConfig[] {
    const inventory = new Set(
        files.filter((file) => file.kind === 'source' && !isGspotPath(file.path)).map((file) => file.path),
    );
    const selected = [...configurations];
    const located = { inventory, projectFolders: new Set(['.', ...listProjectFolders(inventory, selected)]) };
    return selected.flatMap((configuration) => listConfigurationConflicts(root, configuration, located));
}

/**
Find the config of a tool in the root folder that the tool reads first. The conflicting configs follow the order of the
`replace` list of the tool, which is the order in which the tool picks a file, and then its `replace_key` files.
*/
export function findRootConfig(configs: readonly ConflictingConfig[], tool: string): ConflictingConfig | undefined {
    return configs.find((config) => config.tool === tool && !config.path.includes('/'));
}
