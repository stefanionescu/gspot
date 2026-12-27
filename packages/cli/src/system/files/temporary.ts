import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { printWarning } from '#cli/system/terminal.ts';
import { rmSync, mkdtempSync, realpathSync } from 'node:fs';
import { isProcessRunning } from '#cli/system/processes/stop.ts';
import type { FileSystem, TemporaryFolder } from '#cli/types/system.ts';
import { TEMPORARY_FILE_PREFIX, TEMPORARY_REMOVAL_OPTIONS } from '#cli/config/system.ts';

/**
Remove interrupted temporary writes, installs, and check copies whose process has ended. The pattern names the process
in group `pid`.
*/
export function deleteStaleTemporaryPaths(fileSystem: FileSystem, folder: string, pattern: RegExp): void {
    const names = fileSystem.list(folder);
    if (names.length === 0) return;
    const parent = fileSystem.readCanonicalPath(folder);
    for (const name of names) {
        const pid = pattern.exec(name)?.groups?.['pid'];
        if (pid === undefined || isProcessRunning(Number(pid))) continue;
        const path = join(parent, name);
        try {
            rmSync(path, TEMPORARY_REMOVAL_OPTIONS);
        } catch (error) {
            printWarning(`gspot did not remove the temporary path ${path}: ${String(error)}`);
        }
    }
}

/**
Makes an empty folder in the system temporary folder that removes itself, with everything in it, when disposed.
Use the real system path, which on Windows expands short folder names, as the paths tools report do.
*/
export function createTemporaryFolder(): TemporaryFolder {
    const folder = mkdtempSync(join(tmpdir(), TEMPORARY_FILE_PREFIX));
    const path = realpathSync.native(folder);
    return {
        path,
        [Symbol.dispose]: () => {
            rmSync(path, TEMPORARY_REMOVAL_OPTIONS);
        },
    };
}
