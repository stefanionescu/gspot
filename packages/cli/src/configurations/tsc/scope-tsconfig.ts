import type { Session } from '#cli/types/tools.ts';
import { mkdirSync, writeFileSync } from 'node:fs';
import type { Scope } from '#cli/types/settings.ts';
import { sep, join, dirname, relative } from 'node:path';
import { selectScopePath } from '#cli/repository/scopes.ts';
import { DECLARATION_EXTENSIONS } from '#cli/config/system.ts';
import type { TypeScriptProject } from '#cli/types/parsers.ts';
import { TSCONFIG_FILE } from '#cli/config/parsers/projects.ts';
import { requireModule } from '#cli/system/package/typescript.ts';
import { getExtension, findLocalPath } from '#cli/system/paths.ts';
import { buildEnforcedTsconfigOptions } from '#cli/configurations/tsc/options.ts';

import {
    SVELTE_TAG,
    TYPESCRIPT_TAG,
    TYPESCRIPT_DEFAULTS,
    TSCONFIG_COPY_FOLDER,
} from '#cli/config/configurations/shared.ts';

/**
Build the tsconfig of a scope that authors no TypeScript project. It lists the TypeScript files of the scope with the
declaration files, which carry no `typescript` tag, and includes its Svelte components.
*/
function buildStandaloneTsconfig(
    session: Session,
    scope: Scope,
    folder: string,
    typeRoots: string[],
): Record<string, unknown> {
    const ownFiles = session.repository.files.filter(
        (file) => selectScopePath(file.path, session.scopes) === scope.path,
    );
    const sources = ownFiles
        .filter(
            (file) => file.tags.includes(TYPESCRIPT_TAG) || DECLARATION_EXTENSIONS.includes(getExtension(file.path)),
        )
        .filter((ownFile) => ownFile.kind === 'source');
    const components = ownFiles.filter((ownFile) => ownFile.kind === 'source' && ownFile.tags.includes(SVELTE_TAG));
    return {
        compilerOptions: {
            ...TYPESCRIPT_DEFAULTS,
            ...buildEnforcedTsconfigOptions(session.settings.level, scope),
            typeRoots,
        },
        files: sources.map((source) => {
            const sourceFile = relative(folder, join(session.root, source.path));
            return sep === '/' ? sourceFile : sourceFile.split(sep).join('/');
        }),
        ...(components.length > 0 && {
            include: components.map((component) => {
                const componentFile = relative(folder, join(session.root, component.path));
                return sep === '/' ? componentFile : componentFile.split(sep).join('/');
            }),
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
    const typeRoots = projectRoots.map((path) => {
        const typeRoot = relative(folder, path);
        return sep === '/' ? typeRoot : typeRoot.split(sep).join('/');
    });
    if (authored !== undefined) {
        const { files, types } = readAuthoredTypes(authored, folder);
        const extended = relative(folder, authored.path);
        return {
            extends: sep === '/' ? extended : extended.split(sep).join('/'),
            files: [
                ...authored.config.fileNames.map((path) => {
                    const authoredFile = relative(folder, path);
                    return sep === '/' ? authoredFile : authoredFile.split(sep).join('/');
                }),
                ...files,
            ],
            compilerOptions: {
                ...(authored.config.options.typeRoots === undefined && { typeRoots }),
                ...(types !== undefined && { types }),
            },
        };
    }
    return buildStandaloneTsconfig(session, scope, folder, typeRoots);
}

/**
List the type roots that TypeScript finds from a folder of the user's repository. They lie in the tree that holds the
installed packages, because the hook checks a revision in a copy that holds none. A root above that tree is left out,
as the `@types` folders there belong to no project of the user's repository.
*/
export function listTypeRoots(session: Pick<Session, 'toolsRoot'>, folder: string): string[] {
    const ts = requireModule('typescript');
    const roots = ts.getEffectiveTypeRoots({}, { getCurrentDirectory: () => join(session.toolsRoot, folder) }) ?? [];
    return roots.filter((path) => findLocalPath(session.toolsRoot, path) !== undefined);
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
            const typesFile = relative(folder, path);
            return [sep === '/' ? typesFile : typesFile.split(sep).join('/')];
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
