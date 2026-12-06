import { posix } from 'node:path';
import { isUtf8 } from 'node:buffer';
import { getExtension } from '#cli/system/paths.ts';
import { GSPOT_FOLDER } from '#cli/config/system.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { tagFile } from '#cli/repository/files/tags.ts';
import { getPointerPath } from '#cli/manifests/configs.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import type { Configuration } from '#cli/types/manifests.ts';
import { readOptionalBytes } from '#cli/system/files/reads.ts';
import { findBlockSpan } from '#cli/parsers/formats/managed-blocks.ts';
import { hasGeneratedHeader } from '#cli/repository/files/ownership.ts';
import { MARKERS, GITATTRIBUTES_FILE } from '#cli/config/parsers/formats.ts';

import type {
    TrackedFile,
    FileKindRules,
    GeneratedPathRule,
    RepositoryListing,
    FileClassification,
} from '#cli/types/repository.ts';
import {
    SET_STATE,
    LFS_FILTER,
    SET_VALUES,
    NOTICE_FILE,
    SOURCE_KIND,
    UNSET_STATE,
    BANNER_BYTES,
    KIND_ORIGINS,
    LICENSE_FILE,
    LICENSE_TAGS,
    DIFF_ATTRIBUTE,
    EXTENSION_TAGS,
    TEXT_ATTRIBUTE,
    BUILD_LAUNCHERS,
    FILTER_ATTRIBUTE,
    VENDORED_FOLDERS,
    MARKDOWN_EXTENSION,
    VENDORED_ATTRIBUTE,
    GENERATED_ATTRIBUTE,
    GENERATOR_OUTPUT_BANNERS,
} from '#cli/config/repository/files.ts';

function findConfiguredKind(path: string, rules: FileKindRules): FileClassification | undefined {
    const attribute = findAttributeKind(rules.attributes.get(path));
    if (attribute !== undefined) return attribute;
    const generated = rules.generatedPaths.find(
        (rule) =>
            (rule.scopePath === '' || path === rule.scopePath || path.startsWith(`${rule.scopePath}/`)) &&
            rule.isMatch(path),
    );
    return generated === undefined ? undefined : { kind: 'generated', origin: generated.configuration };
}

function findAttributeKind(attributes: Record<string, string> | undefined): FileClassification | undefined {
    if (attributes === undefined) return undefined;
    const generated = attributes[GENERATED_ATTRIBUTE];
    if (generated !== undefined && SET_VALUES.has(generated)) return { kind: 'generated', origin: GITATTRIBUTES_FILE };
    const vendored = attributes[VENDORED_ATTRIBUTE];
    if (vendored !== undefined && SET_VALUES.has(vendored)) return { kind: 'vendored', origin: GITATTRIBUTES_FILE };
    const isBinary = attributes[DIFF_ATTRIBUTE] === UNSET_STATE || attributes[FILTER_ATTRIBUTE] === LFS_FILTER;
    return isBinary ? { kind: 'binary', origin: GITATTRIBUTES_FILE } : undefined;
}

function isLicenseFile(path: string): boolean {
    const name = posix.basename(path);
    const tags = EXTENSION_TAGS[getExtension(name)] ?? [];
    return (LICENSE_FILE.test(name) || NOTICE_FILE.test(name)) && tags.every((tag) => LICENSE_TAGS.has(tag));
}

function findGeneratedKind(path: string, prefix: Buffer): FileClassification | undefined {
    if (path === GSPOT_PATHS.valePackages || path.startsWith(`${GSPOT_PATHS.valePackages}/`))
        return { kind: 'vendored', origin: KIND_ORIGINS.gspot };
    if (path === GSPOT_FOLDER || path.startsWith(`${GSPOT_FOLDER}/`))
        return { kind: 'generated', origin: KIND_ORIGINS.gspot };
    if (BUILD_LAUNCHERS.has(posix.basename(path))) return { kind: 'generated', origin: KIND_ORIGINS.buildLauncher };
    const start = prefix.subarray(0, BANNER_BYTES).toString('utf8');
    return hasGeneratedHeader(start) || GENERATOR_OUTPUT_BANNERS.some(({ pattern }) => pattern.test(start))
        ? { kind: 'generated', origin: KIND_ORIGINS.banner }
        : undefined;
}

function holdsOnlyManagedBlock(path: string, text: string): boolean {
    const span = findBlockSpan(path, text);
    const authored = span === undefined ? text : text.slice(0, span.start) + text.slice(span.end);
    return authored !== text && authored.trim() === '';
}

function detectManagedDocument(root: string, file: RepositoryListing['files'][number]): FileClassification {
    if (file.isSymlink || !file.path.endsWith(MARKDOWN_EXTENSION) || !file.prefix.includes(MARKERS.markdown.start))
        return SOURCE_KIND;
    // Bytes that are not UTF-8 give no text, as a missing file does: the file stays source, and `repository/encoding`
    // reports it.
    const bytes = readOptionalBytes(root, file.path, file.path);
    if (bytes === undefined || !isUtf8(bytes)) return SOURCE_KIND;
    return holdsOnlyManagedBlock(file.path, bytes.toString('utf8'))
        ? { kind: 'generated', origin: KIND_ORIGINS.gspot }
        : SOURCE_KIND;
}

function detectFileKind(
    file: { root: string; listed: RepositoryListing['files'][number]; isBinary: boolean },
    rules: FileKindRules,
): FileClassification {
    const { root, listed, isBinary } = file;
    const { path, prefix } = listed;
    const configured = findConfiguredKind(path, rules);
    if (configured) return configured;
    if (isBinary && rules.attributes.get(path)?.[TEXT_ATTRIBUTE] !== SET_STATE)
        return { kind: 'binary', origin: KIND_ORIGINS.content };
    if (isLicenseFile(path)) return { kind: 'vendored', origin: KIND_ORIGINS.license };
    const managed = findGeneratedKind(path, prefix);
    if (managed) return managed;
    if (
        path
            .split('/')
            .slice(0, -1)
            .some((segment) => VENDORED_FOLDERS.has(segment))
    )
        return { kind: 'vendored', origin: KIND_ORIGINS.vendoredFolder };
    return detectManagedDocument(root, listed);
}

function buildGeneratedPathRule(scopePath: string, configuration: Configuration): GeneratedPathRule | undefined {
    const { generated, name, configs } = configuration;
    const paths = [
        ...generated.map((file) => posix.join(scopePath, file)),
        // A pointer with folders gives one pattern for each folder pattern, because files get their kind before gspot
        // can list the folders that hold them.
        ...configs.flatMap((config) =>
            (config.pointer?.folders ?? ['']).flatMap((folder) => getPointerPath(config, scopePath, folder) ?? []),
        ),
    ];
    if (paths.length === 0) return undefined;
    return {
        configuration: name,
        scopePath: paths.every((path) => scopePath === '' || path === scopePath || path.startsWith(`${scopePath}/`))
            ? scopePath
            : '',
        isMatch: buildPathMatcher(paths),
    };
}

export function buildTrackedFile(
    root: string,
    file: RepositoryListing['files'][number],
    rules: FileKindRules,
): TrackedFile {
    const tagged = tagFile(file);
    const kind = detectFileKind({ root, listed: file, isBinary: tagged.isBinary }, rules);
    return {
        path: file.path,
        kind: kind.kind,
        kindOrigin: kind.origin,
        tags: tagged.tags,
        executable: file.executable,
        size: file.size,
    };
}

export function listConfigurationGeneratedPaths(selected: Map<string, Configuration[]>): GeneratedPathRule[] {
    return selected
        .entries()
        .flatMap(([scopePath, configurations]) =>
            configurations.flatMap((configuration) => buildGeneratedPathRule(scopePath, configuration) ?? []),
        )
        .toArray();
}

export function listGeneratedPaths(files: TrackedFile[]): ReadonlySet<string> {
    return new Set(files.filter(({ kind }) => kind === 'generated').map(({ path }) => path));
}
