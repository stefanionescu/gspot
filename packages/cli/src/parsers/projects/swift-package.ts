import { posix } from 'node:path';
import type { RunCache } from '#cli/types/system.ts';
import type { SwiftModule } from '#cli/types/parsers.ts';
import { extractParentFolder } from '#cli/system/paths.ts';
import { readTrackedText } from '#cli/system/files/reads.ts';
import { listSwiftMemberCalls } from '#cli/parsers/code/swift.ts';
import { SWIFTPM_TARGET_FOLDERS } from '#cli/config/parsers/projects.ts';

function selectDefaultFolder(folders: readonly string[], packageFolder: string, swiftFiles: string[]): string {
    const present = folders.find((folder) =>
        swiftFiles.some((file) => file.startsWith(`${posix.join(packageFolder, folder)}/`)),
    );
    return present ?? folders[0] ?? '';
}

/**
A target whose name or path is not a plain string is left out, because its folder is unknown.
*/
export async function listPackageModules(cache: RunCache, path: string, swiftFiles: string[]): Promise<SwiftModule[]> {
    const packageFolder = extractParentFolder(path);
    const calls = await listSwiftMemberCalls(cache, readTrackedText(cache, path));
    return calls.flatMap((call) => {
        const folders = SWIFTPM_TARGET_FOLDERS[call.member];
        if (folders === undefined) return [];
        const name = call.strings.get('name');
        if (name === undefined) return [];
        const targetPath = call.strings.has('path')
            ? call.strings.get('path')
            : posix.join(selectDefaultFolder(folders, packageFolder, swiftFiles), name);
        if (targetPath === undefined) return [];
        const folder = posix.join(packageFolder, targetPath);
        return [{ name, files: swiftFiles.filter((file) => file.startsWith(`${folder}/`)) }];
    });
}
