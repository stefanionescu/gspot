import { sep, isAbsolute } from 'node:path';
import { isInFolder } from '#cli/system/paths.ts';
import { GSPOT_FOLDER } from '#cli/config/system.ts';
import type { FileSystem } from '#cli/types/system.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import { HEADER_LINES_CHECKED, GENERATED_HEADER_LINE } from '#cli/config/repository/files.ts';

function hasGeneratedFileHeader(fileSystem: FileSystem, path: string): boolean {
    const file = fileSystem.readKeepingLinks(path);
    if (file === undefined || file.isSymlink === true) return false;
    return hasGeneratedHeader(file.bytes.toString('utf8'));
}

export function hasGeneratedHeader(text: string): boolean {
    const lines = text.split('\n', HEADER_LINES_CHECKED);
    return lines.some((line) => GENERATED_HEADER_LINE.test(line));
}

export function isGspotOwned(path: string, fileSystem: FileSystem, generatedPatterns: string[]): boolean {
    if (path === '..' || isAbsolute(path) || path.startsWith('../') || path.startsWith(`..${sep}`)) return false;
    if (isInFolder(path, GSPOT_FOLDER)) return true;
    return (
        hasGeneratedFileHeader(fileSystem, path) ||
        generatedPatterns.some((pattern) => buildPathMatcher([pattern])(path))
    );
}
