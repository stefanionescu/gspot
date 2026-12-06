import { isUtf8 } from 'node:buffer';
import { GspotError } from '#cli/system/errors.ts';
import { splitSystemPath } from '#cli/system/paths.ts';
import { sep, join, relative, isAbsolute } from 'node:path';
import type { RunCache, PathBytes } from '#cli/types/system.ts';
import { openSync, readSync, closeSync, lstatSync, readFileSync, realpathSync } from 'node:fs';

import {
    MISSING_PATH_CODES,
    FILE_ENCODING_MESSAGE,
    UNREADABLE_FILE_CODES,
    MISSING_TRACKED_FILE_MESSAGE,
} from '#cli/config/system.ts';

export const UTF8_FILES = Symbol('utf8 files');

function readFilePrefix(path: string, limit: number): Buffer {
    const buffer = Buffer.alloc(limit);
    const descriptor = openSync(path, 'r');
    let offset = 0;
    try {
        while (offset < limit) {
            const count = readSync(descriptor, buffer, { offset, length: limit - offset, position: offset });
            if (count === 0) break;
            offset += count;
        }
        return buffer.subarray(0, offset);
    } finally {
        closeSync(descriptor);
    }
}

export function decodeCachedText(source: string | RunCache, bytes: Buffer, label: string): string {
    if (typeof source === 'string') return decodeUtf8File(label, bytes);
    const held = source.texts.get(bytes);
    if (held !== undefined) return held;
    const text = decodeUtf8File(label, bytes);
    source.texts.set(bytes, text);
    return text;
}

export function findBytes(source: string | RunCache, path: string, label: string): Buffer | undefined {
    try {
        return readBytes(source, path);
    } catch (error) {
        if ([...MISSING_PATH_CODES].some((code) => error instanceof Error && 'code' in error && error.code === code))
            return undefined;
        if (UNREADABLE_FILE_CODES.some((code) => error instanceof Error && 'code' in error && error.code === code))
            throw new GspotError('filesystem', `${label} could not be read. Check the file and its permissions.`, {
                cause: error,
            });
        throw error;
    }
}

/**
Read file bytes inside a folder, and refuse a link outside it. A run cache keeps the bytes of the first read.
*/
export function readBytes(source: string | RunCache, path: string): Buffer;

export function readBytes(source: RunCache, path: string, options: { limit: number }): Buffer;

export function readBytes(source: string | RunCache, path: string, options?: { limit: number }): Buffer {
    if (typeof source === 'string') return readFileSync(readRequiredContainedPath(realpathSync(source), path));
    const held = source.sources.get(path);
    if (options !== undefined)
        return (
            held?.subarray(0, options.limit) ??
            readFilePrefix(readRequiredContainedPath(source.root, path), options.limit)
        );
    if (held !== undefined) return held;
    const bytes = readFileSync(readRequiredContainedPath(source.root, path));
    source.sources.set(path, bytes);
    return bytes;
}

export function readContents(sourceRoot: string, paths: string[]): PathBytes {
    const contents: PathBytes = new Map();
    for (const path of paths) {
        try {
            contents.set(path, readBytes(sourceRoot, path));
        } catch (error) {
            if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
            contents.set(path, undefined);
        }
    }
    return contents;
}

/**
Read tracked UTF-8 text and refuse a missing file. A tracked link whose target is missing is present, and reads as
empty text, because Git tracks the link and not its target.
*/
export function readTrackedText(source: string | RunCache, path: string): string {
    const bytes = findBytes(source, path, path);
    const text = bytes === undefined ? undefined : decodeCachedText(source, bytes, path);
    if (text !== undefined) return text;
    const root = typeof source === 'string' ? source : source.root;
    if (lstatSync(join(root, path), { throwIfNoEntry: false })?.isSymbolicLink() === true) return '';
    throw new GspotError(
        'filesystem',
        MISSING_TRACKED_FILE_MESSAGE.replace('{path}', () => path),
    );
}

export function readContainedPath(root: string, path: string): string | undefined {
    const canonicalPath = realpathSync.native(join(root, path));
    const local = relative(realpathSync.native(root), canonicalPath);
    return local === '..' || isAbsolute(local) || local.startsWith('../') || local.startsWith(`..${sep}`)
        ? undefined
        : canonicalPath;
}

export function readRequiredContainedPath(root: string, path: string): string {
    const target = readContainedPath(root, join(...splitSystemPath(path)));
    if (target === undefined)
        throw new GspotError(
            'filesystem',
            `${path} links to a file outside the repository. Replace the link with the file.`,
        );
    return target;
}

/**
Decode the bytes of a file as UTF-8, and refuse other bytes with `message`, which names the file at `{path}`.
*/
export function decodeUtf8File(path: string, bytes: Buffer, message = FILE_ENCODING_MESSAGE): string {
    const text = isUtf8(bytes) ? bytes.toString('utf8') : undefined;
    if (text === undefined)
        throw new GspotError(
            'filesystem',
            message.replace('{path}', () => path),
        );
    return text;
}
