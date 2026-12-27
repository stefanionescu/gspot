import { join } from 'node:path';
import { printWarning } from '#cli/system/terminal.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { COPIES_FOLDER } from '#cli/config/repository/git.ts';
import { GITIGNORE_FILE } from '#cli/config/repository/files.ts';
import type { FileSystem, TemporaryFolder } from '#cli/types/system.ts';
import { deleteStaleTemporaryPaths } from '#cli/system/files/temporary.ts';
import { rmSync, rmdirSync, mkdtempSync, readdirSync, realpathSync } from 'node:fs';
import { OWNER_WRITABLE_FILE, TEMPORARY_REMOVAL_OPTIONS } from '#cli/config/system.ts';
import { COPY_FOLDER_NAME, COPY_IGNORE_TEXT, COPY_FOLDER_TRIES } from '#cli/config/engine.ts';

const heldRoots = new Set<string>();

function deleteCopiesFolder(root: string): void {
    const parent = join(root, COPIES_FOLDER);
    try {
        if (readdirSync(parent).some((name) => name !== GITIGNORE_FILE)) return;
        rmSync(join(parent, GITIGNORE_FILE), { force: true });
        rmdirSync(parent);
    } catch (error) {
        const code = error instanceof Error && 'code' in error ? error.code : undefined;
        if (code === 'ENOENT') return;
        if (code === 'ENOTEMPTY') {
            openFileSystem(root).write(`${COPIES_FOLDER}/${GITIGNORE_FILE}`, {
                bytes: Buffer.from(COPY_IGNORE_TEXT),
                mode: OWNER_WRITABLE_FILE,
            });
            return;
        }
        printWarning(`gspot did not remove the check copy folder ${parent}: ${String(error)}`);
    }
}

function deleteCopyFolder(path: string): void {
    try {
        rmSync(path, TEMPORARY_REMOVAL_OPTIONS);
    } catch (error) {
        printWarning(`gspot did not remove the check copy ${path}: ${String(error)}`);
    }
}

/**
Create the folder of a new copy. Another run removes the copies folder when its last copy ends, which can fall between
the two steps here, so a missing folder starts them again, up to a fixed number of tries.
*/
function createOwnedCopy(fileSystem: FileSystem): string {
    for (let tries = 1; ; tries += 1) {
        try {
            fileSystem.createPrivateFolder(COPIES_FOLDER);
            const created = mkdtempSync(join(fileSystem.readCanonicalPath(COPIES_FOLDER), `${String(process.pid)}-`));
            return realpathSync.native(created);
        } catch (error) {
            if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT') || tries === COPY_FOLDER_TRIES)
                throw error;
        }
    }
}

/**
Keep the ignore file of the copies until a run ends, because tools that walk the repository read it.
*/
export function holdCopyFolder(root: string): Disposable {
    heldRoots.add(root);
    return {
        [Symbol.dispose]: () => {
            heldRoots.delete(root);
            deleteCopiesFolder(root);
        },
    };
}

/**
Keep copies inside the repository so linked packages share its root. Reclaim only copies whose owner has exited.
*/
export function createCopyFolder(root: string): TemporaryFolder {
    const fileSystem = openFileSystem(root);
    const path = createOwnedCopy(fileSystem);
    const copy = {
        path,
        [Symbol.dispose]: () => {
            deleteCopyFolder(path);
            if (!heldRoots.has(root)) deleteCopiesFolder(root);
        },
    };
    try {
        fileSystem.write(`${COPIES_FOLDER}/${GITIGNORE_FILE}`, {
            bytes: Buffer.from(COPY_IGNORE_TEXT),
            mode: OWNER_WRITABLE_FILE,
        });
        deleteStaleTemporaryPaths(fileSystem, COPIES_FOLDER, COPY_FOLDER_NAME);
        return copy;
    } catch (error) {
        copy[Symbol.dispose]();
        throw error;
    }
}
