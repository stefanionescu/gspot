import type { Files } from '#cli/types/system.ts';
import { GspotError } from '#cli/system/errors.ts';
import { compareText } from '#cli/system/text/order.ts';
import { listEnclosingFolders } from '#cli/system/paths.ts';
import { LINK_REFUSAL, PRIVATE_FOLDER } from '#cli/config/system.ts';
import { readRequiredContainedPath } from '#cli/system/files/reads.ts';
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
    try {
        const target = path === '' ? root : buildBoundedPath(root, path);
        if (!lstatSync(target).isDirectory())
            throw new GspotError('filesystem', `${path || '.'} is not a folder. Choose a folder.`);
        return readdirSync(target).toSorted((left, right) => compareText(left, right));
    } catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return [];
        throw error;
    }
}

export function openFiles(root: string): Files {
    const canonical = realpathSync(root);
    const files: Files = {
        deleteFolder(path) {
            try {
                rmdirSync(buildBoundedPath(canonical, path));
            } catch (error) {
                throw buildWriteError(path, error);
            }
        },
        deleteTree(path) {
            try {
                const stat = files.readStats(path);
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
        readStats(path) {
            try {
                return lstatSync(buildBoundedPath(canonical, path));
            } catch (error) {
                if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return undefined;
                throw error;
            }
        },
        read: (path) => readBoundedFile(canonical, path),
        readKeepingLinks: (path) => readBoundedKeepingLinks(canonical, path),
        write: replaceBoundedFile.bind(undefined, canonical),
        deleteFile: deleteBoundedFile.bind(undefined, canonical),
        createPrivateFolder: createBoundedFolder.bind(undefined, canonical),
    };
    return files;
}

export function deleteEmptyFolders(files: Files, path: string): void {
    const slash = path.lastIndexOf('/');
    const parents = listEnclosingFolders(slash === -1 ? '' : path.slice(0, slash)).slice(0, -1);
    for (const folder of parents) {
        if (files.list(folder).length > 0) return;
        files.deleteFolder(folder);
    }
}

/**
Call canEnter for each entry below start. A true result enters the folder.
*/
export function walkFiles(files: Files, start: string, canEnter: (path: string) => boolean): void {
    const pending = [start];
    for (let folder = pending.pop(); folder !== undefined; folder = pending.pop()) {
        const names = files.list(folder);
        const paths = folder === '' ? names : names.map((name) => `${folder}/${name}`);
        pending.push(...paths.filter((path) => canEnter(path)));
    }
}
