import { randomUUID } from 'node:crypto';
import { join, dirname } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { GspotError } from '#cli/system/errors.ts';
import { splitSystemPath } from '#cli/system/paths.ts';
import type { FileContents } from '#cli/types/system.ts';

import {
    openSync,
    closeSync,
    lstatSync,
    mkdirSync,
    fchmodSync,
    renameSync,
    type Stats,
    unlinkSync,
    readFileSync,
    readlinkSync,
    writeFileSync,
} from 'node:fs';
import {
    MODE_BITS,
    PRIVATE_FILE,
    WRITABLE_FILE,
    READ_ONLY_FILE,
    OWNER_WRITE_BIT,
    PERMISSION_BITS,
    WRITE_FAILURE_CODES,
    TEMPORARY_FILE_PREFIX,
    TEMPORARY_FILE_SUFFIX,
} from '#cli/config/system.ts';

function createFolder(folder: string): void {
    try {
        mkdirSync(folder);
    } catch (error) {
        if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST')) throw error;
    }
}

function prepareParentFolder(folder: string): Stats {
    try {
        return lstatSync(folder);
    } catch (error) {
        if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
    }
    createFolder(folder);
    return lstatSync(folder);
}

/**
Keep only the permissions that the system file API shows. Windows shows a read-only flag.
*/
function normalizeFileMode(file: Pick<FileContents, 'mode' | 'isSymlink'>): number {
    if (file.isSymlink) return PERMISSION_BITS;
    if (process.platform !== 'win32') return file.mode;
    return (file.mode & OWNER_WRITE_BIT) === 0 ? READ_ONLY_FILE : WRITABLE_FILE;
}

function readRegularFile(absolutePath: string, stat: Stats, path: string): FileContents {
    if (!stat.isFile()) throw new GspotError('filesystem', `${path} is not a regular file. Use a regular file.`);
    const bytes = readFileSync(absolutePath);
    return { bytes, mode: normalizeFileMode({ mode: stat.mode & MODE_BITS }) };
}

function writeTemporaryFile(path: string, contents: FileContents): void {
    const file = openSync(path, 'wx', PRIVATE_FILE);
    try {
        writeFileSync(file, contents.bytes);
        fchmodSync(file, contents.mode);
    } catch (error) {
        closeSync(file);
        unlinkSync(path);
        throw error;
    }
    closeSync(file);
}

export function buildWriteError(path: string, error: unknown): unknown {
    if (WRITE_FAILURE_CODES.some((code) => error instanceof Error && 'code' in error && error.code === code))
        return new GspotError(
            'filesystem',
            `Cannot write ${path}. Check its permissions and whether the filesystem is read-only, then run the command again.`,
            { cause: error },
        );
    return error;
}

/**
Build the absolute path of a file after a check that every parent names a real folder, not a link.
*/
export function buildBoundedPath(root: string, path: string, statParent: (path: string) => Stats = lstatSync): string {
    const segments = splitSystemPath(path);
    let folder = root;
    const parents = segments.slice(0, -1);
    for (const segment of parents) {
        folder = join(folder, segment);
        const stat = statParent(folder);
        if (!stat.isDirectory() || stat.isSymbolicLink())
            throw new GspotError(
                'filesystem',
                `A parent of ${path} is a link or is not a folder. Choose a folder without links.`,
            );
    }
    return join(root, ...segments);
}

export function isSameContents(found: FileContents | undefined, expected: FileContents | undefined): boolean {
    if (found === undefined || expected === undefined) return found === expected;
    const read = { ...found, mode: normalizeFileMode(found) };
    const requested = { ...expected, mode: normalizeFileMode(expected) };
    return isDeepStrictEqual(read, requested);
}

/**
Build the absolute path of a file, create missing parents, and refuse parents that link or name no folder.
*/
export function preparePath(root: string, path: string): string {
    try {
        return buildBoundedPath(root, path, prepareParentFolder);
    } catch (error) {
        throw buildWriteError(path, error);
    }
}

export function readBoundedFile(root: string, path: string): FileContents | undefined {
    try {
        const target = buildBoundedPath(root, path);
        return readRegularFile(target, lstatSync(target), path);
    } catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return undefined;
        throw error;
    }
}

export function readBoundedKeepingLinks(root: string, path: string): FileContents | undefined {
    try {
        const target = buildBoundedPath(root, path);
        const stat = lstatSync(target);
        return stat.isSymbolicLink()
            ? { bytes: Buffer.from(readlinkSync(target)), mode: PERMISSION_BITS, isSymlink: true }
            : readRegularFile(target, stat, path);
    } catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return undefined;
        throw error;
    }
}

export function replaceBoundedFile(root: string, path: string, contents: FileContents): void {
    const target = preparePath(root, path);
    const temporary = join(
        dirname(target),
        `${TEMPORARY_FILE_PREFIX}${String(process.pid)}-${randomUUID()}${TEMPORARY_FILE_SUFFIX}`,
    );
    let hasTemporaryFile = false;
    try {
        writeTemporaryFile(temporary, contents);
        hasTemporaryFile = true;
        const onDisk = process.platform === 'win32' ? lstatSync(target, { throwIfNoEntry: false }) : undefined;
        if (onDisk?.isFile() === true && (onDisk.mode & OWNER_WRITE_BIT) === 0) unlinkSync(target);
        renameSync(temporary, target);
        hasTemporaryFile = false;
    } catch (error) {
        throw buildWriteError(path, error);
    } finally {
        if (hasTemporaryFile) unlinkSync(temporary);
    }
}
