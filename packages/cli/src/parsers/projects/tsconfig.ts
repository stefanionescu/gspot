import type ts from 'typescript';
import { remember } from '#cli/system/cache.ts';
import type { RunCache } from '#cli/types/system.ts';
import { readFileSync, realpathSync } from 'node:fs';
import { tsconfigSchema } from '#cli/schemas/parsers.ts';
import { GspotError, hasErrorCode } from '#cli/system/errors.ts';
import { GSPOT_FOLDER, NODE_MODULES } from '#cli/config/system.ts';
import { requireTypescript } from '#cli/system/package/typescript.ts';
import { join, dirname, resolve, relative, isAbsolute } from 'node:path';
import type { ParsedTsconfig, TypeScriptProject } from '#cli/types/parsers.ts';
import { readText, readRequiredContainedPath } from '#cli/system/files/reads.ts';
import { isInside, convertToPosixPath, listEnclosingFolders } from '#cli/system/paths.ts';

import {
    TSCONFIG_FILE,
    TS_NO_FILES_CODE,
    PATHS_BASE_OPTION,
    TS_EMPTY_FILES_CODE,
    TS_UNKNOWN_VALUE_CODE,
    MISSING_EXTENDED_CONFIG,
} from '#cli/config/parsers/projects.ts';

const PARSED_TSCONFIGS = Symbol('parsed tsconfigs');

function readReferencedProjects(root: string, path: string, cache: RunCache): Map<string, ParsedTsconfig> {
    const ts = requireTypescript();
    const projects = new Map<string, ParsedTsconfig>();
    const pending = [resolve(path)];
    const owners = new Map<string, string>();
    for (let projectPath = pending.shift(); projectPath !== undefined; projectPath = pending.shift()) {
        if (projects.has(projectPath)) continue;
        const parsed = readTsconfig(root, projectPath, cache);
        if (parsed === undefined) {
            const owner = owners.get(projectPath) ?? path;
            throw new GspotError(
                'configuration',
                `${convertToPosixPath(relative(root, owner))} references ${convertToPosixPath(relative(root, projectPath))}, which has no tsconfig.json. Fix the reference.`,
            );
        }
        projects.set(projectPath, parsed);
        pending.push(
            ...(parsed.projectReferences ?? []).map((reference) => {
                const referenced = resolve(ts.resolveProjectReferencePath(reference));
                owners.set(referenced, projectPath);
                return referenced;
            }),
        );
    }
    return projects;
}

function parseTsconfig(path: string, text: string, host: ts.ParseConfigHost): ParsedTsconfig {
    const ts = requireTypescript();
    const fileName = convertToPosixPath(path);
    const source = ts.parseConfigFileTextToJson(fileName, text);
    if (source.error !== undefined) throw new Error(ts.flattenDiagnosticMessageText(source.error.messageText, '\n'));
    const json: unknown = source.config;
    const authored = tsconfigSchema.parse(json);
    const tsconfigFiles = [path];
    const sourceFile: ts.TsConfigSourceFile = ts.parseJsonText(fileName, text);
    const parsed = ts.parseJsonSourceFileConfigFileContent(
        sourceFile,
        {
            ...host,
            readFile: (file) => {
                const contents = host.readFile(file);
                if (contents !== undefined) tsconfigFiles.push(file);
                return contents;
            },
        },
        dirname(fileName),
        undefined,
        fileName,
    );
    const errors = parsed.errors.filter(
        (error) =>
            error.code !== TS_EMPTY_FILES_CODE &&
            error.code !== TS_NO_FILES_CODE &&
            error.code !== TS_UNKNOWN_VALUE_CODE,
    );
    if (errors.length > 0)
        throw new Error(errors.map((error) => ts.flattenDiagnosticMessageText(error.messageText, '\n')).join('\n'));
    return {
        ...parsed,
        raw: authored,
        tsconfigFiles,
        extendedTsconfigFiles: sourceFile.extendedSourceFiles ?? [],
    };
}

function buildCompilerHost(
    root: string,
    scopePath: string,
    cache: RunCache,
    options: ts.CompilerOptions,
): ts.CompilerHost {
    const ts = requireTypescript();
    const host = ts.createCompilerHost(options);
    const libraryFile = ts.getDefaultLibFilePath(options);
    const libraries = new Set([dirname(dirname(libraryFile))]);
    const readCanonicalPath = host.realpath?.bind(host);
    const getSourceFile = host.getSourceFile.bind(host);
    host.getSourceFile = (path, languageVersion, _onError, isRecreated) =>
        getSourceFile(
            path,
            languageVersion,
            (message) => {
                throw new Error(message);
            },
            isRecreated,
        );
    host.getCurrentDirectory = () => join(root, scopePath);
    host.realpath = (path) => {
        const target = readCanonicalPath?.(path) ?? path;
        const local = convertToPosixPath(relative(root, path));
        if (
            (isInside(local) && local.split('/').includes(NODE_MODULES)) ||
            [...libraries].some((library) => isInside(relative(library, path)))
        ) {
            const marker = convertToPosixPath(target).indexOf(`/${NODE_MODULES}/`);
            if (marker !== -1) libraries.add(target.slice(0, marker + `/${NODE_MODULES}`.length));
        }
        return target;
    };
    host.readFile = (path) =>
        [...libraries].some((library) => isInside(relative(library, path)))
            ? ts.sys.readFile(path)
            : readCompilerFile(root, path, cache);
    return host;
}

function readCompilerFile(root: string, path: string, cache: RunCache): string | undefined {
    const local = convertToPosixPath(relative(root, path));
    try {
        const segments = local.split('/');
        const dependency = segments.indexOf(NODE_MODULES);
        if (dependency !== -1 && segments[0] !== GSPOT_FOLDER) {
            if (dependency > 0 && isInside(local))
                readRequiredContainedPath(realpathSync(root), segments.slice(0, dependency).join('/'));
            return readFileSync(path, 'utf8');
        }
        return readText(cache, local);
    } catch (error) {
        if (hasErrorCode(error, 'ENOENT')) return undefined;
        throw error;
    }
}

function buildTsconfigError(path: string, error: unknown): GspotError {
    const detail = error instanceof Error ? error.message : String(error);
    const missing = MISSING_EXTENDED_CONFIG.exec(detail)?.[1];
    const message =
        missing === undefined || missing.startsWith('.') || isAbsolute(missing)
            ? `Cannot read the compiler settings in ${path}: ${detail}`
            : `${path} extends ${missing}, which is not installed. Install the project dependencies, then run the command again.`;
    return new GspotError('configuration', message, { cause: error });
}

export function readTsconfig(root: string, path: string, cache: RunCache): ParsedTsconfig | undefined {
    const ts = requireTypescript();
    try {
        return remember(
            cache,
            PARSED_TSCONFIGS,
            JSON.stringify([root, resolve(path)]),
            (): ParsedTsconfig | undefined => {
                const text = readCompilerFile(root, path, cache);
                return text === undefined
                    ? undefined
                    : parseTsconfig(path, text, {
                          ...ts.sys,
                          readFile: (file) => readCompilerFile(root, file, cache),
                      });
            },
        );
    } catch (error) {
        throw buildTsconfigError(convertToPosixPath(relative(root, path)), error);
    }
}

/**
Resolve a tsconfig like readTsconfig, and treat a tsconfig that fails to load as absent. typescript/tsconfig reports
that file in its scope, so the caller goes on without it.
*/
export function readLoadableTsconfig(root: string, path: string, cache: RunCache): ParsedTsconfig | undefined {
    try {
        return readTsconfig(root, path, cache);
    } catch (error) {
        if (error instanceof GspotError && error.code === 'configuration') return undefined;
        throw error;
    }
}

/**
Get the folder that the targets of `paths` start from: `baseUrl` when the tsconfig sets it, and otherwise the folder of
the tsconfig that sets `paths`, which TypeScript records whenever `paths` is set.
*/
export function getPathsBase(options: ts.CompilerOptions): string {
    const base = options.baseUrl ?? options[PATHS_BASE_OPTION];
    if (typeof base !== 'string') throw new TypeError('TypeScript recorded no folder for the paths of a tsconfig.');
    return base;
}

export function readTsconfigProject(
    root: string,
    scopePath: string,
    files: string[],
    cache: RunCache,
): TypeScriptProject | undefined {
    for (const folder of listEnclosingFolders(scopePath)) {
        const path = join(root, folder, TSCONFIG_FILE);
        const config = readLoadableTsconfig(root, path, cache);
        if (config === undefined) continue;
        const projects = readReferencedProjects(root, path, cache);
        const members = new Set(
            projects.values().flatMap((project) => project.fileNames.map((file) => convertToPosixPath(file))),
        );
        return folder !== scopePath && files.some((file) => !members.has(convertToPosixPath(join(root, file))))
            ? undefined
            : { path, config, projects };
    }
    return undefined;
}

export function listSourceFiles(
    root: string,
    scopePath: string,
    cache: RunCache,
    config: ParsedTsconfig,
): ts.SourceFile[] {
    const ts = requireTypescript();
    const program = ts.createProgram({
        rootNames: config.fileNames,
        options: config.options,
        ...(config.projectReferences !== undefined && { projectReferences: config.projectReferences }),
        host: buildCompilerHost(root, scopePath, cache, config.options),
    });
    return program
        .getSourceFiles()
        .filter(
            (source) => !program.isSourceFileDefaultLibrary(source) && !program.isSourceFileFromExternalLibrary(source),
        );
}
