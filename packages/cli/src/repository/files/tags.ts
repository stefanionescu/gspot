import { posix } from 'node:path';
import { getExtension } from '#cli/system/paths.ts';
import { SHEBANG_TAG } from '#cli/config/manifests.ts';
import { WHITESPACE_RUN } from '#cli/config/system.ts';
import type { FileTags, RepositoryListing } from '#cli/types/repository.ts';
import { LOCKFILES, JAVASCRIPT_RUNTIMES } from '#cli/config/parsers/projects.ts';

import {
    TEXT_TAG,
    BINARY_TAG,
    SCRIPT_TAG,
    SYMLINK_TAG,
    RUNTIME_TAG,
    SHEBANG_TAGS,
    DOCKERIGNORE,
    DOTENV_PREFIX,
    FILENAME_TAGS,
    ENV_SPLIT_FLAG,
    EXTENSION_TAGS,
    SHEBANG_PREFIX,
    DEFAULT_DIALECT,
    TRAILING_VERSION,
    BINARY_EXTENSIONS,
    DOCKERFILE_FILENAME,
    DOCKERFILE_EXTENSION,
    INTERPRETER_DIALECTS,
    SHEBANG_INTERPRETERS,
    ENV_EXECUTABLE_SUFFIX,
} from '#cli/config/repository/files.ts';

function listShebangTags(firstLine: string): string[] {
    const parsed = parseShebang(firstLine);
    if (parsed === undefined) return [];
    const interpreter = SHEBANG_INTERPRETERS.has(parsed) ? parsed : parsed.replace(TRAILING_VERSION, '');
    const shebang = SHEBANG_INTERPRETERS.get(interpreter);
    if (shebang === undefined) return [];
    const dialect = INTERPRETER_DIALECTS.get(interpreter) ?? DEFAULT_DIALECT;
    const runtime = JAVASCRIPT_RUNTIMES.find((name) => name === interpreter);
    return [
        ...(SHEBANG_TAGS[shebang] ?? []),
        `${SHEBANG_TAG}${shebang}`,
        ...(shebang === SCRIPT_TAG ? [dialect] : []),
        ...(runtime === undefined ? [] : [`${RUNTIME_TAG}${runtime}`]),
    ];
}

function tagTextFile(tags: Set<string>, firstLine: string): FileTags {
    for (const tag of listShebangTags(firstLine)) tags.add(tag);
    if (INTERPRETER_DIALECTS.values().some((dialect) => tags.has(dialect))) tags.delete(DEFAULT_DIALECT);
    tags.add(TEXT_TAG);
    return { tags: [...tags], isBinary: false };
}

/**
Tell whether a file name takes the dockerfile tag. `Dockerfile` does, and so does a name such as `Dockerfile-dev` or
`Dockerfile_base` with no dot. `Dockerfile.prod` does when its last extension has no tags of its own and is not
`.dockerignore`. So does a name whose extension is `.dockerfile` in any letter case.
*/
function isDockerfileName(base: string): boolean {
    const extension = posix.extname(base).toLowerCase();
    if (extension === DOCKERFILE_EXTENSION) return true;
    return DOCKERFILE_FILENAME.test(base) && extension !== DOCKERIGNORE && EXTENSION_TAGS[extension] === undefined;
}

function parseShebang(firstLine: string): string | undefined {
    if (!firstLine.startsWith(SHEBANG_PREFIX)) return undefined;
    const tokens = firstLine.slice(SHEBANG_PREFIX.length).trim().split(WHITESPACE_RUN);
    let index = 0;
    if (tokens[index]?.endsWith(ENV_EXECUTABLE_SUFFIX) === true) index += 1;
    if (tokens[index] === ENV_SPLIT_FLAG) index += 1;
    const word = tokens[index];
    return word === undefined || word === '' ? undefined : posix.basename(word);
}

export function listPathTags(path: string): string[] {
    const extension = getExtension(path);
    const base = posix.basename(path);
    const flags: Array<[boolean, string]> = [
        [LOCKFILES.some((lockfile) => lockfile.file === base), 'lockfile'],
        [isDockerfileName(base), 'dockerfile'],
        [base.startsWith(DOTENV_PREFIX), 'dotenv'],
    ];
    return [
        ...(EXTENSION_TAGS[extension] ?? []),
        ...(FILENAME_TAGS.get(base) ?? []),
        ...flags.filter(([isSet]) => isSet).map(([, tag]) => tag),
    ];
}

export function tagFile(file: RepositoryListing['files'][number]): FileTags {
    const tags = new Set<string>([
        ...listPathTags(file.path),
        ...(file.isSymlink ? [SYMLINK_TAG] : []),
        ...(file.executable ? ['executable'] : []),
    ]);
    if (BINARY_EXTENSIONS.has(getExtension(file.path)) || file.prefix.includes(0))
        return { tags: [BINARY_TAG, ...tags], isBinary: true };
    const text = file.prefix.toString('utf8');
    const newline = text.indexOf('\n');
    return tagTextFile(tags, newline === -1 ? text : text.slice(0, newline));
}

export function listTaggedExtensions(...tags: string[]): string[] {
    return Object.entries(EXTENSION_TAGS)
        .filter(([, owned]) => owned.some((tag) => tags.includes(tag)))
        .map(([extension]) => extension);
}
