import type { Session } from '#cli/types/tools.ts';
import { mkdirSync, writeFileSync } from 'node:fs';
import type { Scope } from '#cli/types/settings.ts';
import { join, dirname, relative } from 'node:path';
import { listOwnFiles } from '#cli/repository/scopes.ts';
import type { TrackedFile } from '#cli/types/repository.ts';
import { DECLARATION_EXTENSIONS } from '#cli/config/system.ts';
import type { TypeScriptProject } from '#cli/types/parsers.ts';
import { TSCONFIG_FILE } from '#cli/config/parsers/projects.ts';
import { requireTypescript } from '#cli/system/package/typescript.ts';
import { extractExtension, convertToPosixPath } from '#cli/system/paths.ts';
import { listEnforcedTsconfigOptions } from '#cli/configurations/tsc/options.ts';

import {
    SVELTE_TAG,
    TYPESCRIPT_TAG,
    TYPESCRIPT_DEFAULTS,
    TSCONFIG_COPY_FOLDER,
} from '#cli/config/configurations/shared.ts';

function buildTsconfig(
    session: Session,
    scope: Scope,
    file: string,
    authored: TypeScriptProject | undefined,
): Record<string, unknown> {
    const { root } = session;
    const projectRoots = listTypeRoots(
        session,
        authored === undefined ? scope.path : relative(root, dirname(authored.path)),
    );
    const folder = dirname(file);
    const typeRoots = projectRoots.map((path) => convertToPosixPath(relative(folder, path)));
    if (authored !== undefined) {
        const { files, types } = readAuthoredTypes(authored, folder);
        return {
            extends: convertToPosixPath(relative(folder, authored.path)),
            files: [...authored.config.fileNames.map((path) => convertToPosixPath(relative(folder, path))), ...files],
            compilerOptions: {
                ...(authored.config.options.typeRoots === undefined && { typeRoots }),
                ...(types !== undefined && { types }),
            },
        };
    }
    const ownFiles = listOwnFiles(session.repository.files, session.scopes, scope.path);
    const sources = listTypeScriptFiles(ownFiles).filter((ownFile) => ownFile.kind === 'source');
    const components = ownFiles.filter((ownFile) => ownFile.kind === 'source' && ownFile.tags.includes(SVELTE_TAG));
    return {
        compilerOptions: {
            ...TYPESCRIPT_DEFAULTS,
            ...listEnforcedTsconfigOptions(session.settings.level, scope),
            typeRoots,
        },
        files: sources.map((source) => convertToPosixPath(relative(folder, join(root, source.path)))),
        ...(components.length > 0 && {
            include: components.map((component) => convertToPosixPath(relative(folder, join(root, component.path)))),
        }),
    };
}

/**
List the type roots that TypeScript finds from a folder of the user's repository. They lie in the tree that holds the
installed packages, because the hook checks a revision in a copy that holds none.
*/
export function listTypeRoots(session: Pick<Session, 'toolsRoot'>, folder: string): string[] {
    const ts = requireTypescript();
    return ts.getEffectiveTypeRoots({}, { getCurrentDirectory: () => join(session.toolsRoot, folder) }) ?? [];
}

/**
List the TypeScript files among `files`, with the declaration files, which carry no `typescript` tag.
*/
export function listTypeScriptFiles(files: TrackedFile[]): TrackedFile[] {
    return files.filter(
        (file) => file.tags.includes(TYPESCRIPT_TAG) || DECLARATION_EXTENSIONS.includes(extractExtension(file.path)),
    );
}

/**
Resolve each `types` entry from the folder of the authored project, because TypeScript looks from the generated
config, and the packages that the project installed are out of reach from there.
*/
export function readAuthoredTypes(
    authored: Pick<TypeScriptProject, 'path' | 'config'>,
    folder: string,
): { files: string[]; types?: string[] } {
    const ts = requireTypescript();
    const { options } = authored.config;
    if (options.types === undefined) return { files: [] };
    const found = options.types.map((entry) => {
        const lookup = ts.resolveTypeReferenceDirective(entry, authored.path, options, ts.sys);
        return { entry, path: lookup.resolvedTypeReferenceDirective?.resolvedFileName };
    });
    return {
        files: found.flatMap(({ path }) => (path === undefined ? [] : [convertToPosixPath(relative(folder, path))])),
        types: found.filter(({ path }) => path === undefined).map(({ entry }) => entry),
    };
}

/**
Write the tsconfig of a scope below `folder`. With a `project`, the tsconfig extends that project and lists the
project's files; with none, it lists the scope's TypeScript, declaration, and Svelte component files.

@returns the path of the written file.
*/
export function writeScopeTsconfig(
    session: Session,
    scope: Scope,
    folder: string,
    project: TypeScriptProject | undefined,
): string {
    const path = join(folder, TSCONFIG_COPY_FOLDER, scope.path, TSCONFIG_FILE);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify(buildTsconfig(session, scope, path, project)));
    return path;
}
