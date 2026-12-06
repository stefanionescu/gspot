import picomatch from 'picomatch';
import { isUtf8 } from 'node:buffer';
import { posix, extname } from 'node:path';
import { tryParseFile } from '#cli/parsers/validation.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import type { Configuration } from '#cli/types/manifests.ts';
import { readOptionalBytes } from '#cli/system/files/reads.ts';
import { INI_EXTENSIONS } from '#cli/config/parsers/formats.ts';
import { parseSharedFile } from '#cli/parsers/formats/shared-files.ts';
import { listProjectFolders } from '#cli/repository/detection/scopes.ts';
import { GSPOT_FOLDER, REGEXP_SYNTAX_CHARACTERS } from '#cli/config/system.ts';
import type { TrackedFile, ConflictingConfig } from '#cli/types/repository.ts';

function listReplacementConflicts(root: string, paths: string[], replacement: ConflictingConfig): ConflictingConfig[] {
    return paths
        .filter((path) => {
            const bytes = readOptionalBytes(root, path, path);
            if (bytes === undefined) return false;
            // A file that gspot replaces whole conflicts whatever its bytes, and only UTF-8 text holds a section.
            if (replacement.table === undefined && replacement.key === undefined) return true;
            return isUtf8(bytes) && hasToolSection(bytes.toString('utf8'), path, replacement);
        })
        .map((path) => ({ ...replacement, path }));
}

function listConfigurationConflicts(
    root: string,
    configuration: Configuration,
    files: { inventory: Set<string>; projectFolders: Set<string> },
): ConflictingConfig[] {
    const replacements = configuration.tools.flatMap((tool) =>
        (tool.replace ?? []).map((entry): ConflictingConfig => {
            if (typeof entry === 'string') return { tool: tool.name, path: entry, shared: false };
            return {
                tool: tool.name,
                path: entry.file,
                shared: true,
                ...(entry.table !== undefined && { table: entry.table }),
                ...(entry.key !== undefined && { key: entry.key }),
                ...(entry.pointer === true && { pointer: true }),
            };
        }),
    );
    return replacements.flatMap((replacement) => {
        const isReplacedPath = buildPathMatcher([replacement.path, `**/${replacement.path}`]);
        // A manifest names a config that cascades below the project roots with a leading dot.
        const isCascading = posix.basename(replacement.path).startsWith('.');
        const paths = [...files.inventory].filter(
            (path) => isReplacedPath(path) && (isCascading || files.projectFolders.has(posix.dirname(path))),
        );
        const isUnlistedLiteralPath =
            !picomatch.scan(replacement.path).isGlob && !files.inventory.has(replacement.path);
        const bytes = isUnlistedLiteralPath ? readOptionalBytes(root, replacement.path, replacement.path) : undefined;
        const isRootOnly = bytes !== undefined && isUtf8(bytes);
        return listReplacementConflicts(root, [...paths, ...(isRootOnly ? [replacement.path] : [])], replacement);
    });
}

function hasTablePath(value: unknown, segments: readonly string[]): boolean {
    let node = value;
    for (const segment of segments) {
        if (
            typeof node !== 'object' ||
            node === null ||
            Array.isArray(node) ||
            node instanceof Date ||
            !Object.hasOwn(node, segment)
        )
            return false;
        node = Reflect.get(node, segment);
    }
    return true;
}

export function hasToolSection(
    text: string,
    path: string,
    selector: Pick<ConflictingConfig, 'key' | 'table'>,
): boolean {
    const extension = extname(path);
    if (selector.table !== undefined && INI_EXTENSIONS.has(extension)) {
        const escapedTable = selector.table.replaceAll(REGEXP_SYNTAX_CHARACTERS, String.raw`\$&`);
        const header = new RegExp(String.raw`^\s*\[${escapedTable}(?::[^\]]+)?\]\s*(?:[#;].*)?$`, 'mu');
        return header.test(text);
    }
    const segments = selector.key === undefined ? (selector.table as string).split('.') : [selector.key];
    return hasTablePath(
        tryParseFile(() => parseSharedFile(path, text, extension)),
        segments,
    );
}

/**
A replaced file that is not UTF-8 reads as absent, as a missing file does, and `repository/encoding` reports it. The
configs of a tool keep the order of its `replace` list, which the carryover readers rely on.
*/
export function listConflictingConfigs(
    root: string,
    files: TrackedFile[],
    configurations: Iterable<Configuration>,
): ConflictingConfig[] {
    const inventory = new Set(
        files
            .filter(
                (file) =>
                    file.kind === 'source' && !(file.path === GSPOT_FOLDER || file.path.startsWith(`${GSPOT_FOLDER}/`)),
            )
            .map((file) => file.path),
    );
    const selected = [...configurations];
    const located = { inventory, projectFolders: new Set(['.', ...listProjectFolders(inventory, selected)]) };
    return selected.flatMap((configuration) => listConfigurationConflicts(root, configuration, located));
}
