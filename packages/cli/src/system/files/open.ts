import { GspotError } from '#cli/system/errors.ts';
import type { FileSystem } from '#cli/types/system.ts';
import { compareText } from '#cli/system/text/order.ts';
import { LINK_REFUSAL, PRIVATE_FOLDER } from '#cli/config/system.ts';
import { readRequiredContainedPath } from '#cli/system/files/reads.ts';
import { readUnlessMissing, listEnclosingFolders } from '#cli/system/paths.ts';
import { rmSync, chmodSync, lstatSync, mkdirSync, rmdirSync, unlinkSync, readdirSync, realpathSync } from 'node:fs';

import {
    preparePath,
    buildWriteError,
    readBoundedFile,
    buildBoundedPath,
    replaceBoundedFile,
    readBoundedKeepingLinks,
} from '#cli/system/files/bounded.ts';

function createBoundedFolder(root: string, path: string): void {
    try {
        const target = preparePath(root, path);
        try {
            mkdirSync(target, { mode: PRIVATE_FOLDER });
        } catch (error) {
            if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST')) throw error;
        }
        if (!lstatSync(target).isDirectory())
            throw new GspotError('filesystem', `${path} is not a folder. Choose a folder.`);
        chmodSync(target, PRIVATE_FOLDER);
    } catch (error) {
        throw buildWriteError(path, error);
    }
}

function deleteBoundedFile(root: string, path: string): void {
    try {
        unlinkSync(buildBoundedPath(root, path));
    } catch (error) {
        throw buildWriteError(path, error);
    }
}

function listBoundedFolder(root: string, path: string): string[] {
    const names = readUnlessMissing(() => {
        const target = path === '' ? root : buildBoundedPath(root, path);
        if (!lstatSync(target).isDirectory())
            throw new GspotError('filesystem', `${path || '.'} is not a folder. Choose a folder.`);
        return readdirSync(target);
    });
    return (names ?? []).toSorted((left, right) => compareText(left, right));
}

export function openFileSystem(root: string): FileSystem {
    const canonical = realpathSync(root);
    const fileSystem: FileSystem = {
        deleteFolder(path) {
            try {
                rmdirSync(buildBoundedPath(canonical, path));
            } catch (error) {
                throw buildWriteError(path, error);
            }
        },
        deleteTree(path) {
            try {
                const stat = fileSystem.readStats(path);
                if (stat?.isSymbolicLink() === true) throw new GspotError('filesystem', `${path} ${LINK_REFUSAL}`);
                if (stat?.isDirectory() === false)
                    throw new GspotError('filesystem', `${path} is not a folder. Choose a folder.`);
                if (stat !== undefined) rmSync(buildBoundedPath(canonical, path), { recursive: true, force: true });
            } catch (error) {
                throw buildWriteError(path, error);
            }
        },
        readCanonicalPath: (path) => (path === '' ? canonical : readRequiredContainedPath(canonical, path)),
        list: (path) => listBoundedFolder(canonical, path),
        // buildBoundedPath throws for a missing parent folder, so the read of a missing path covers it too.
        readStats: (path) => readUnlessMissing(() => lstatSync(buildBoundedPath(canonical, path))),
        read: (path) => readBoundedFile(canonical, path),
        readKeepingLinks: (path) => readBoundedKeepingLinks(canonical, path),
        write: replaceBoundedFile.bind(undefined, canonical),
        deleteFile: deleteBoundedFile.bind(undefined, canonical),
        createPrivateFolder: createBoundedFolder.bind(undefined, canonical),
    };
    return fileSystem;
}

export function deleteEmptyFolders(fileSystem: FileSystem, path: string): void {
    const slash = path.lastIndexOf('/');
    const parents = listEnclosingFolders(slash === -1 ? '' : path.slice(0, slash)).slice(0, -1);
    for (const folder of parents) {
        if (fileSystem.list(folder).length > 0) return;
        fileSystem.deleteFolder(folder);
    }
}

/**
Call canEnter for each entry below start. A true result enters the folder.
*/
export function walkFiles(fileSystem: FileSystem, start: string, canEnter: (path: string) => boolean): void {
    const pending = [start];
    for (let folder = pending.pop(); folder !== undefined; folder = pending.pop()) {
        const names = fileSystem.list(folder);
        const paths = folder === '' ? names : names.map((name) => `${folder}/${name}`);
        pending.push(...paths.filter((path) => canEnter(path)));
    }
}
