import { join } from 'node:path';
import picomatch from 'picomatch';
import { globSync } from 'tinyglobby';
import { statSync, lstatSync, readdirSync } from 'node:fs';

function hasSymlinkPrefix(folder: string, pattern: string): boolean {
    const { base } = picomatch.scan(pattern);
    const segments = base.split('/').filter((segment) => segment !== '' && segment !== '.');
    return segments.some(
        (_, index) =>
            lstatSync(join(folder, ...segments.slice(0, index + 1)), { throwIfNoEntry: false })?.isSymbolicLink() ===
            true,
    );
}

export function listMatchingPaths(folder: string, patterns: string[], ignored: string[]): string[] {
    const positive = patterns.filter((pattern) => !hasSymlinkPrefix(folder, pattern));
    return globSync(positive, {
        cwd: folder,
        dot: true,
        ignore: ignored,
        followSymbolicLinks: false,
        expandDirectories: false,
    });
}

export function measureFolder(path: string): number {
    const listed = readdirSync(path, { recursive: true, withFileTypes: true });
    const files = listed.filter((file) => file.isFile());
    return files.reduce((total, file) => total + statSync(join(file.parentPath, file.name)).size, 0);
}
