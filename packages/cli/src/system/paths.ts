import { realpathSync } from 'node:fs';
import { GspotError, hasErrorCode } from '#cli/system/errors.ts';
import { sep, posix, resolve, relative, isAbsolute } from 'node:path';

import {
    PATH_SEPARATORS,
    RESERVED_SEGMENTS,
    MISSING_PATH_CODES,
    UNSAFE_PATH_MESSAGE,
    DECLARATION_EXTENSIONS,
    INSTALLED_DEPENDENCY_FOLDERS,
} from '#cli/config/system.ts';

export function convertToPosixPath(path: string): string {
    return sep === '/' ? path : path.split(sep).join('/');
}

/**
Build the path from a folder to a path with `/` separators on every platform, from native paths or paths with `/`.
*/
export function buildRelativePath(from: string, to: string): string {
    return convertToPosixPath(relative(from, to));
}

export function isInside(local: string): boolean {
    return !(local === '..' || isAbsolute(local) || local.startsWith('../') || local.startsWith(`..${sep}`));
}

/**
Test whether a path with `/` separators is the folder or sits inside it. The empty folder is the root, which holds
every path.
*/
export function isInFolder(path: string, folder: string): boolean {
    return folder === '' || path === folder || path.startsWith(`${folder}/`);
}

/**
Name a path by its path from the root when it sits inside the root, and by its absolute path when it sits outside.
*/
export function labelPath(root: string, path: string): string {
    const local = buildRelativePath(root, path);
    return local === '' || !isInside(local) ? path : local;
}

/**
Resolve a path argument from the working folder, relative to the root. The refusal of a path outside the root names
the argument: a flag such as --paths, or Path for a positional argument.
*/
export function buildArgumentPath(root: string, cwd: string, subject: string, argument = 'Path'): string {
    const path = buildRelativePath(root, resolve(cwd, subject));
    if (!isInside(path)) throw new GspotError('arguments', `${argument} ${subject} is outside this repository.`);
    return path;
}

/**
Extract the extension with its dot, in lower case. A declaration extension such as '.d.ts' stays whole.
*/
export function extractExtension(path: string): string {
    const base = posix.basename(path);
    const declaration = DECLARATION_EXTENSIONS.find((extension) => base.endsWith(extension));
    if (declaration !== undefined) return declaration;
    const index = base.lastIndexOf('.');
    return index <= 0 ? '' : base.slice(index).toLowerCase();
}

export function stripTrailingSlashes(path: string): string {
    let end = path.length;
    while (end > 0 && path[end - 1] === '/') end -= 1;
    return path.slice(0, end);
}

export function extractParentFolder(path: string): string {
    const slash = path.lastIndexOf('/');
    return slash === -1 ? '' : path.slice(0, slash);
}

/**
Extract the base name without its extension. A declaration extension such as `.d.mts` counts as one.
*/
export function extractBaseName(path: string): string {
    const base = posix.basename(path);
    const extension = extractExtension(base);
    return base.slice(0, base.length - extension.length);
}

export function includeParentFolders(paths: readonly string[]): Set<string> {
    const covered = new Set(paths);
    for (const path of paths) {
        const segments = path.split('/');
        for (let depth = 1; depth < segments.length; depth += 1) covered.add(segments.slice(0, depth).join('/'));
    }
    return covered;
}

export function listEnclosingFolders(folder: string): string[] {
    let walked = folder === '.' ? '' : folder;
    const folders = [walked];
    while (walked !== '') {
        walked = extractParentFolder(walked);
        folders.push(walked);
    }
    return folders;
}

/**
Find the nearest of the folders that holds a path, so that a lookup costs the folder depth.
*/
export function findEnclosingFolder(path: string, folders: ReadonlySet<string>): string | undefined {
    for (const folder of listEnclosingFolders(path)) if (folders.has(folder)) return folder;
    return undefined;
}

export function buildModuleSpecifier(fromFile: string, toFile: string): string {
    const relativePath = buildRelativePath(posix.dirname(fromFile), toFile);
    return relativePath.startsWith('../') ? relativePath : `./${relativePath}`;
}

export function isInInstalledFolder(path: string): boolean {
    return path.split('/').some((segment) => INSTALLED_DEPENDENCY_FOLDERS.has(segment));
}

export function splitSystemPath(path: string): string[] {
    const segments = path.split('/');
    const systemSegments = process.platform === 'win32' ? path.split(PATH_SEPARATORS) : segments;
    if (systemSegments.some((segment) => RESERVED_SEGMENTS.has(segment) || segment.includes('\0')))
        throw new GspotError(
            'filesystem',
            UNSAFE_PATH_MESSAGE.replace('{path}', () => JSON.stringify(path)),
        );
    return segments;
}

export function findCanonicalPath(path: string): string | undefined {
    try {
        return convertToPosixPath(realpathSync.native(path));
    } catch (error) {
        if ([...MISSING_PATH_CODES].some((code) => hasErrorCode(error, code))) return undefined;
        throw error;
    }
}
