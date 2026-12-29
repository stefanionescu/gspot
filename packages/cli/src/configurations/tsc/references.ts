import type { Session } from '#cli/types/tools.ts';
import { chmodSync, writeFileSync } from 'node:fs';
import { findLocalPath } from '#cli/system/paths.ts';
import { join, resolve, relative, isAbsolute } from 'node:path';
import { requireModule } from '#cli/system/package/typescript.ts';
import { GSPOT_FOLDER, PRIVATE_FILE } from '#cli/config/system.ts';
import type { ParsedTsconfig } from '#cli/types/parsers/projects.ts';
import type { TypeScriptReferenceCopy } from '#cli/types/configurations/shared.ts';
import { readTsconfig, getPathsBase, listSourceFiles } from '#cli/parsers/projects/tsconfig.ts';

import {
    TSC_REFERENCE_BUNDLE,
    TSCONFIG_TSBUILDINFO,
    TSC_CONFIG_INPUT_PATHS,
    TSC_COMPILER_INPUT_PATHS,
    TSC_REFERENCE_OUTPUT_FOLDER,
} from '#cli/config/configurations/shared.ts';

function convertToCopyPath(value: unknown, copy: TypeScriptReferenceCopy): unknown {
    if (Array.isArray(value)) return value.map((path: unknown) => convertToCopyPath(path, copy));
    if (typeof value !== 'string' || !isAbsolute(value)) return value;
    const local = findLocalPath(copy.root, value);
    return local === undefined ? value : join(copy.copyRoot, local);
}

function buildCopyPaths(
    options: ParsedTsconfig['options'],
    copy: TypeScriptReferenceCopy,
): Record<string, unknown[]> | undefined {
    if (options.paths === undefined) return undefined;
    const base = getPathsBase(options);
    return Object.fromEntries(
        Object.entries(options.paths).map(([name, aliases]) => [
            name,
            aliases.map((alias) => convertToCopyPath(resolve(base, alias), copy)),
        ]),
    );
}

function buildReferenceTsconfig(
    copy: TypeScriptReferenceCopy & { path: string; config: ParsedTsconfig },
): Record<string, unknown> {
    const ts = requireModule('typescript');
    const { root, copyRoot, path, config } = copy;
    const output = join(copyRoot, GSPOT_FOLDER, TSC_REFERENCE_OUTPUT_FOLDER, relative(root, path));
    const paths = buildCopyPaths(config.options, copy);
    return {
        ...config.raw,
        ...Object.fromEntries(TSC_CONFIG_INPUT_PATHS.map((name) => [name, convertToCopyPath(config.raw[name], copy)])),
        references: config.projectReferences?.map((reference) => ({
            ...reference,
            path: join(copyRoot, relative(root, ts.resolveProjectReferencePath(reference))),
        })),
        compilerOptions: {
            ...config.raw.compilerOptions,
            ...Object.fromEntries(
                TSC_COMPILER_INPUT_PATHS.map((name) => [name, convertToCopyPath(config.options[name], copy)]),
            ),
            ...(paths !== undefined && { paths }),
            outDir: output,
            ...(config.options.declarationDir !== undefined && { declarationDir: output }),
            ...(config.options.outFile !== undefined && { outFile: join(output, TSC_REFERENCE_BUNDLE) }),
            tsBuildInfoFile: join(output, TSCONFIG_TSBUILDINFO),
        },
    };
}

/**
Rewrites each copied tsconfig so reference builds write their output into the copy.
*/
export function writeReferenceProjects(copy: TypeScriptReferenceCopy): void {
    const { root, copyRoot, projects, cache } = copy;
    const configurations = new Map([
        ...projects,
        ...projects.values().flatMap((config) =>
            config.extendedTsconfigFiles.flatMap((path) => {
                const extended = readTsconfig(root, path, cache);
                return extended === undefined ? [] : [[path, extended] as const];
            }),
        ),
    ]);
    for (const [path, config] of configurations) {
        const target = join(copyRoot, relative(root, path));
        chmodSync(target, PRIVATE_FILE);
        writeFileSync(target, JSON.stringify(buildReferenceTsconfig({ ...copy, path, config })));
    }
}

export function listCompilerFiles(session: Session, projects: Iterable<readonly [string, ParsedTsconfig]>): string[] {
    return [...projects]
        .flatMap(([scopePath, config]) => [
            ...config.tsconfigFiles,
            ...listSourceFiles(session.root, scopePath, session.cache, config).map((source) => source.fileName),
        ])
        .map((path) => findLocalPath(session.root, path))
        .filter((path) => path !== undefined);
}
