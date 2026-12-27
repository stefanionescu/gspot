import { realpathSync } from 'node:fs';
import { GspotError } from '#cli/system/errors.ts';
import { sep, posix, resolve, relative, isAbsolute } from 'node:path';

import {
    PATH_SEPARATORS,
    RESERVED_SEGMENTS,
    MISSING_PATH_CODES,
    UNSAFE_PATH_MESSAGE,
    DECLARATION_EXTENSIONS,
} from '#cli/config/system.ts';

/**
Compare repository paths. Git uses slashes on every platform. The empty folder is the root.
*/
export function isInFolder(path: string, folder: string, excluded?: readonly string[]): boolean {
    if (folder !== '' && path !== folder && !path.startsWith(`${folder}/`)) return false;
    return excluded?.some((child) => isInFolder(path, child)) !== true;
}

/**
Find the path from a folder to a path, with `/` separators on every platform, or undefined when the path sits outside
the folder. The folder itself has the empty path. A path on another drive sits outside, because its path from the
folder is absolute.
*/
export function findLocalPath(folder: string, path: string): string | undefined {
    const nativePath = relative(folder, path);
    const local = sep === '/' ? nativePath : nativePath.split(sep).join('/');
    return local === '..' || isAbsolute(local) || local.startsWith('../') ? undefined : local;
}

/**
Resolve a path argument from the working folder, relative to the root. The refusal of a path outside the root names
the argument: a flag such as --paths, or Path for a positional argument.
*/
export function buildArgumentPath(root: string, cwd: string, subject: string, argument = 'Path'): string {
    const path = findLocalPath(root, resolve(cwd, subject));
    if (path === undefined) throw new GspotError('arguments', `${argument} ${subject} is outside this repository.`);
    return path;
}

/**
Get the extension with its dot, in lower case. A declaration extension such as '.d.ts' stays whole.
*/
export function getExtension(path: string): string {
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

/**
Get the base name without its extension. A declaration extension such as `.d.mts` counts as one.
*/
export function getBaseName(path: string): string {
    const base = posix.basename(path);
    const extension = getExtension(base);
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
        const slash = walked.lastIndexOf('/');
        walked = slash === -1 ? '' : walked.slice(0, slash);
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

/**
Run a read of a path, and give undefined when the path is missing, also when a folder on the path is a file.
*/
export function readUnlessMissing<T>(read: () => T): T | undefined {
    try {
        return read();
    } catch (error) {
        if ([...MISSING_PATH_CODES].some((code) => error instanceof Error && 'code' in error && error.code === code))
            return undefined;
        throw error;
    }
}

export function readCanonicalPath(path: string): string | undefined {
    return readUnlessMissing(() => {
        const canonical = realpathSync.native(path);
        return sep === '/' ? canonical : canonical.split(sep).join('/');
    });
}
