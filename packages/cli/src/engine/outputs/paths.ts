import { sep, posix, isAbsolute } from 'node:path';
import { DRIVE_LETTER } from '#cli/config/system.ts';
import { escapeRegExp } from '#cli/system/patterns.ts';
import { COPIES_FOLDER } from '#cli/config/repository/git.ts';
import { findCanonicalPath, convertToPosixPath } from '#cli/system/paths.ts';

const COPY_ROOT = new RegExp(`^(?<repository>.*)/${escapeRegExp(COPIES_FOLDER)}/[^/]+(?<folder>/.*)?$`, 'u');

/**
List the forms of a folder path. A copy lists the folder of the repository too, because a tool that follows a link to an
installed package reports the path in the repository.
*/
function listRootForms(root: string): string[] {
    const forms = [root, findCanonicalPath(root) ?? root];
    const copied = COPY_ROOT.exec(root)?.groups;
    return copied === undefined ? forms : [...forms, `${copied['repository'] ?? ''}${copied['folder'] ?? ''}`];
}

function stripRoot(root: string, file: string): string {
    const prefix = `${root}/`;
    if (file.startsWith(prefix)) return file.slice(prefix.length);
    if (!isAbsolute(file)) return file;
    const canonicalFile = findCanonicalPath(file) ?? file;
    const form = listRootForms(root).find((each) => canonicalFile.startsWith(`${each}/`));
    return form === undefined ? posix.relative(root, canonicalFile) : canonicalFile.slice(form.length + 1);
}

export function buildRootRelativePath(path: string, cwd: string, posixRoot: string): string {
    const file = convertToPosixPath(path);
    const absolute = isAbsolute(file) || DRIVE_LETTER.test(file) ? file : posix.join(convertToPosixPath(cwd), file);
    return stripRoot(posixRoot, absolute);
}

export function listRootPrefixes(root: string): string[] {
    const prefixes = new Set(
        listRootForms(root).flatMap((form) => {
            const native = form.replaceAll('/', () => sep);
            return [`${form}/`, `${native}${sep}`, `${native}/`];
        }),
    );
    return [...prefixes].toSorted((first, second) => second.length - first.length);
}

/**
Remove the prefixes that listRootPrefixes lists from a text, so each path of the root in it reads from the root.
*/
export function stripRootPrefixes(text: string, prefixes: readonly string[]): string {
    let stripped = text;
    for (const prefix of prefixes) stripped = stripped.replaceAll(prefix, '');
    return stripped;
}
