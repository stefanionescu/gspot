import type { Session } from '#cli/types/tools.ts';
import { mkdirSync, writeFileSync } from 'node:fs';
import type { Scope } from '#cli/types/settings.ts';
import { join, dirname, relative } from 'node:path';
import { selectScopePath } from '#cli/repository/scopes.ts';
import type { TrackedFile } from '#cli/types/repository.ts';
import { DECLARATION_EXTENSIONS } from '#cli/config/system.ts';
import { TSCONFIG_FILE } from '#cli/config/parsers/projects.ts';
import { requireModule } from '#cli/system/package/typescript.ts';
import type { TypeScriptProject } from '#cli/types/parsers/projects.ts';
import { buildEnforcedTsconfigOptions } from '#cli/configurations/tsc/options.ts';
import { getExtension, findLocalPath, convertToPosixPath } from '#cli/system/paths.ts';

import {
    SVELTE_TAG,
    TYPESCRIPT_TAG,
    TYPESCRIPT_DEFAULTS,
    TSCONFIG_COPY_FOLDER,
} from '#cli/config/configurations/shared.ts';

/**
A scope without a tsconfig still needs its TypeScript files, declarations and Svelte components.
*/
function buildStandaloneTsconfig(
    session: Session,
    scope: Scope,
    folder: string,
    typeRoots: string[],
): Record<string, unknown> {
    const ownFiles = session.repository.files.filter(
        (file) => file.kind === 'source' && selectScopePath(file.path, session.scopes) === scope.path,
    );
    const sources = ownFiles.filter((file) => isTypeScriptFile(file));
    const components = ownFiles.filter((file) => file.tags.includes(SVELTE_TAG));
    return {
        compilerOptions: {
            ...TYPESCRIPT_DEFAULTS,
            ...buildEnforcedTsconfigOptions(session.settings.level, scope),
            typeRoots,
        },
        files: sources.map((source) => convertToPosixPath(relative(folder, join(session.root, source.path)))),
        ...(components.length > 0 && {
            include: components.map((component) =>
                convertToPosixPath(relative(folder, join(session.root, component.path))),
            ),
        }),
    };
}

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
        const extended = relative(folder, authored.path);
        return {
            extends: convertToPosixPath(extended),
            files: [...authored.config.fileNames.map((path) => convertToPosixPath(relative(folder, path))), ...files],
            compilerOptions: {
                ...(authored.config.options.typeRoots === undefined && { typeRoots }),
                ...(types !== undefined && { types }),
            },
        };
    }
    return buildStandaloneTsconfig(session, scope, folder, typeRoots);
}

/**
Declaration files carry no `typescript` tag, but they still belong to a TypeScript project.
*/
export function isTypeScriptFile(file: TrackedFile): boolean {
    if (file.tags.includes(TYPESCRIPT_TAG)) return true;
    return DECLARATION_EXTENSIONS.includes(getExtension(file.path));
}

/**
List the type roots that TypeScript finds from a folder of the user's repository. They lie in the tree that holds the
installed packages, because the hook checks a revision in a copy that holds none. A root above that tree is left out,
as the `@types` folders there belong to no project of the user's repository.
*/
export function listTypeRoots(session: Pick<Session, 'workTree'>, folder: string): string[] {
    const ts = requireModule('typescript');
    const roots = ts.getEffectiveTypeRoots({}, { getCurrentDirectory: () => join(session.workTree, folder) }) ?? [];
    return roots.filter((path) => findLocalPath(session.workTree, path) !== undefined);
}

/**
Resolve each `types` entry from the folder of the authored project, because TypeScript looks from the generated
config, and the packages that the project installed are out of reach from there.
*/
export function readAuthoredTypes(
    authored: Pick<TypeScriptProject, 'path' | 'config'>,
    folder: string,
): { files: string[]; types?: string[] } {
    const ts = requireModule('typescript');
    const { options } = authored.config;
    if (options.types === undefined) return { files: [] };
    const found = options.types.map((entry) => {
        const lookup = ts.resolveTypeReferenceDirective(entry, authored.path, options, ts.sys);
        return { entry, path: lookup.resolvedTypeReferenceDirective?.resolvedFileName };
    });
    return {
        files: found.flatMap(({ path }) => {
            if (path === undefined) return [];
            return [convertToPosixPath(relative(folder, path))];
        }),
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
