import { resolve } from 'node:path';
import { isUtf8 } from 'node:buffer';
import { realpathSync } from 'node:fs';
import { GspotError } from '#cli/system/errors.ts';
import type { RunCache } from '#cli/types/system.ts';
import { compareText } from '#cli/system/text/order.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { detectSwiftTags } from '#cli/parsers/code/swift.ts';
import { SWIFT_TAG_WORDS } from '#cli/config/parsers/code.ts';
import { detectGrammar } from '#cli/parsers/code/grammars.ts';
import { gitIndexFileSchema } from '#cli/schemas/repository.ts';
import { parseListingLine } from '#cli/repository/git/output.ts';
import { listTrackedFiles } from '#cli/repository/files/tracked.ts';
import { buildTrackedFile } from '#cli/repository/files/classify.ts';
import { parsePathAttributes } from '#cli/repository/git/attributes.ts';
import { detectScopeFolders } from '#cli/repository/detection/scopes.ts';
import { readBytes, readOptionalBytes } from '#cli/system/files/reads.ts';
import { runGit, readGitFlag, readGitPaths } from '#cli/repository/git/run.ts';
import { readDependencyFiles } from '#cli/repository/projects/dependencies.ts';
import type { Repository, ScopeFolder, TrackedFile, UntrackedFiles, RepositoryListing } from '#cli/types/repository.ts';

import {
    GIT_LOCALE,
    INDEX_LINE,
    TRAILING_NEWLINE,
    NOT_REPOSITORY_CODE,
    NOT_REPOSITORY_MESSAGE,
    GIT_TOP_LEVEL_ARGUMENTS,
    SPARSE_CHECKOUT_MESSAGE,
    SPARSE_CHECKOUT_SETTING,
} from '#cli/config/repository/git.ts';
import {
    ROOT_SCOPE,
    SETTINGS_FILE,
    FILE_PREFIX_BYTES,
    NEEDS_GIT_MESSAGE,
    NO_EMPTY_FOLDERS_FLAG,
    GIT_INDEX_FILES_ARGUMENTS,
    UNTRACKED_FOLDERS_ARGUMENTS,
    GIT_UNTRACKED_FILES_ARGUMENTS,
    GIT_CHECK_ATTRIBUTES_ARGUMENTS,
} from '#cli/config/repository/files.ts';

async function readAttributes(root: string, paths: string[]): Promise<Map<string, Record<string, string>>> {
    if (paths.length === 0) return new Map();
    const result = await runGit(root, GIT_CHECK_ATTRIBUTES_ARGUMENTS, {
        stdin: `${paths.join('\0')}\0`,
    });
    if (result.code !== 0) throw new GspotError('git', `Git could not read the attributes: ${result.stderr.trim()}`);
    return parsePathAttributes(result.stdout);
}

// Reading Swift tags may need the grammar. Avoid a download for files without a matching word.
function readSwiftSource(cache: RunCache, file: TrackedFile): string | undefined {
    if (file.kind !== 'source' || detectGrammar(file) !== 'swift') return undefined;
    const bytes = readOptionalBytes(cache, file.path, file.path);
    if (bytes === undefined || !isUtf8(bytes)) return undefined;
    const text = bytes.toString('utf8');
    return SWIFT_TAG_WORDS.test(text) ? text : undefined;
}

export async function listRepositoryFiles(cache: RunCache, untracked?: UntrackedFiles): Promise<RepositoryListing> {
    const root = cache.root;
    const unreadablePaths = [...(untracked?.unreadablePaths ?? [])];
    const indexed = await readGitPaths(root, GIT_INDEX_FILES_ARGUMENTS, {}, unreadablePaths);
    const untrackedPaths =
        untracked?.paths ?? (await readGitPaths(root, GIT_UNTRACKED_FILES_ARGUMENTS, {}, unreadablePaths));
    const index = indexed.map((line) => parseListingLine(INDEX_LINE.exec(line), gitIndexFileSchema));
    const listedFiles = listTrackedFiles(root, index, untrackedPaths);
    const attributes = await readAttributes(
        root,
        listedFiles.map((file) => file.path),
    );
    const files = listedFiles.map((listedFile) => ({
        ...listedFile,
        prefix: listedFile.isSymlink
            ? Buffer.alloc(0)
            : readBytes(cache, listedFile.path, { limit: FILE_PREFIX_BYTES }),
    }));
    return { root, index, attributes, files, unreadablePaths: unreadablePaths.toSorted(compareText) };
}

/**
List the untracked folders that Git lists only without --no-empty-directory, which hold no file that Git does not
ignore.
*/
export async function listEmptyUntrackedFolders(root: string, cancelSignal?: AbortSignal): Promise<string[]> {
    const options = { cancelSignal };
    const untracked = await readGitPaths(root, UNTRACKED_FOLDERS_ARGUMENTS, options);
    const holding = new Set(await readGitPaths(root, [...UNTRACKED_FOLDERS_ARGUMENTS, NO_EMPTY_FOLDERS_FLAG], options));
    return untracked.filter((path) => path.endsWith('/') && !holding.has(path));
}

export async function readRepository(
    cache: RunCache,
    listing: RepositoryListing,
    scopes: ReadonlyArray<Pick<ScopeFolder, 'path' | 'configurations'>> = [],
    canUseSwift?: () => Promise<boolean>,
): Promise<Repository> {
    const { root, index, attributes, unreadablePaths } = listing;
    const fileSystem = openFileSystem(root);
    const tracked: TrackedFile[] = [];
    let isSwiftReady: boolean | undefined;
    for (const listedFile of listing.files) {
        const file = buildTrackedFile(root, listedFile, attributes);
        tracked.push(file);
        if (canUseSwift === undefined || listedFile.isSymlink) continue;
        const text = readSwiftSource(cache, file);
        if (text === undefined) continue;
        isSwiftReady ??= await canUseSwift();
        if (isSwiftReady) file.tags.push(...(await detectSwiftTags(file.path, text)));
    }
    const dependencyFiles = await readDependencyFiles(cache, tracked);
    const discovered = detectScopeFolders(tracked, dependencyFiles);
    const written: ScopeFolder[] = [
        { ...ROOT_SCOPE, configurations: [] },
        ...scopes
            .filter((each) => fileSystem.readStats(each.path)?.isDirectory() === true)
            .map((each): ScopeFolder => ({
                path: each.path,
                configurations: each.configurations,
                origin: SETTINGS_FILE,
            })),
    ];
    return {
        root,
        attributes,
        unreadablePaths,
        index,
        files: tracked,
        paths: new Set(tracked.map((file) => file.path)),
        dependencyFiles,
        scopeFolders: new Map([...discovered, ...written].map((scope) => [scope.path, scope]))
            .values()
            .toArray()
            .toSorted((left, right) => compareText(left.path, right.path)),
    };
}

export async function readRepositoryRoot(start: string): Promise<string> {
    const folder = realpathSync(start);
    const top = await runGit(folder, GIT_TOP_LEVEL_ARGUMENTS, { env: GIT_LOCALE });
    if (top.code === NOT_REPOSITORY_CODE && top.stderr.startsWith(NOT_REPOSITORY_MESSAGE))
        throw new GspotError('git', NEEDS_GIT_MESSAGE);
    if (top.code !== 0)
        throw new GspotError(
            'git',
            top.stderr.includes('must be run in a work tree')
                ? 'This folder is a bare repository or a Git folder, not a work tree. Run gspot in the work tree.'
                : `Git could not open this folder: ${top.stderr.trim()}`,
        );
    const root = resolve(top.stdout.replace(TRAILING_NEWLINE, ''));
    if (await readGitFlag(root, SPARSE_CHECKOUT_SETTING)) throw new GspotError('git', SPARSE_CHECKOUT_MESSAGE);
    return root;
}
