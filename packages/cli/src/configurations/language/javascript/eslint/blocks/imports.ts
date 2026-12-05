import picomatch from 'picomatch';
import { getTable } from '#cli/settings/tables.ts';
import type { Scope } from '#cli/types/settings.ts';
import { FOLDER_CONTENTS } from '#cli/config/system.ts';
import { joinScope, joinScopeGlob } from '#cli/repository/scopes.ts';
import { PATH_SEPARATOR_PATTERN } from '#cli/config/configurations/language.ts';
import { CODE_LANGUAGES } from '#cli/config/configurations/javascript/projects.ts';
import { escapeGlob, escapeRegExp, isGlobExclusion } from '#cli/system/patterns.ts';
import { listExternals, listJavascriptScopes } from '#cli/configurations/language/javascript/sources.ts';
import { readScopeAliases, readPackageAliases } from '#cli/configurations/language/javascript/aliases.ts';

import {
    listNestedScopeGlobs,
    buildScopeOverrideBlocks,
} from '#cli/configurations/language/javascript/eslint/scopes.ts';
import {
    buildScopeFiles,
    buildNodePatterns,
    buildExtensionGlob,
} from '#cli/configurations/language/javascript/eslint/files.ts';
import type {
    EslintBlock,
    EslintBlockFields,
    PlannedEslintFile,
    EslintImportBoundaryRule,
} from '#cli/types/configurations/javascript.ts';
import {
    ANY_DEPTH_PREFIX,
    IMPORT_EXTENSIONS,
    EXTENSIONLESS_CODE,
    FILE_EXTENSION_RULE,
    NODE_SCRIPT_PATTERNS,
    DENO_IMPORT_EXTENSION,
    IMPORT_BOUNDARIES_RULE,
    IMPORT_BOUNDARY_FOLDERS,
    TYPESCRIPT_EXTENSION_MAP,
} from '#cli/config/configurations/javascript/blocks.ts';

export function buildImportStyleBlocks(scopes: Scope[], nodeFiles: string[], denoFolders: Set<string>): EslintBlock[] {
    return buildScopeOverrideBlocks(scopes, {
        read: ({ path, settings }) =>
            denoFolders.has(path) ? DENO_IMPORT_EXTENSION : settings.tables.javascript?.import_extension,
        build: ({ scope: { path }, value, ignores }) =>
            value === undefined
                ? []
                : [
                      {
                          files: [buildExtensionGlob(...CODE_LANGUAGES), ...buildNodePatterns(nodeFiles, path)].map(
                              (pattern) => [joinScopeGlob(path, '**/*'), pattern],
                          ),
                          ignores,
                          settings: {
                              n: {
                                  tryExtensions: IMPORT_EXTENSIONS,
                                  typescriptExtensionMap: value === 'js' ? TYPESCRIPT_EXTENSION_MAP : [],
                              },
                          },
                          rules: {
                              [FILE_EXTENSION_RULE]:
                                  value === 'extensionless'
                                      ? ['error', 'always', EXTENSIONLESS_CODE]
                                      : ['error', 'always'],
                          },
                      },
                  ],
    });
}

export function listImportBoundaryFolders(scopes: Scope[]): string[] {
    const scopePaths = scopes.map((scope) => escapeGlob(scope.path)).filter((path) => path !== '');
    const boundaries = scopes.flatMap(({ settings }) => settings.tables.javascript?.import_boundaries ?? []);
    return [...new Set([...IMPORT_BOUNDARY_FOLDERS, ...scopePaths, ...boundaries])];
}

export function buildImportBoundariesRule(scopes: Scope[], aliases: Record<string, string>): EslintImportBoundaryRule {
    const externals = listExternals(scopes);
    return [
        'error',
        {
            folders: listImportBoundaryFolders(scopes),
            aliases,
            ...(externals.length > 0 && { externals }),
        },
    ];
}

export function buildScopeImportBlocks(planned: Pick<PlannedEslintFile, 'session' | 'nodeFiles'>): EslintBlock[] {
    const {
        session: { root, cache, scopes },
        nodeFiles,
    } = planned;
    return scopes
        .filter((scope) => scope.path !== '')
        .map((scope) => {
            const path = scope.path;
            const aliases = readScopeAliases(root, path, cache);
            return {
                files: [
                    joinScopeGlob(path, buildExtensionGlob(...CODE_LANGUAGES)),
                    ...buildNodePatterns(nodeFiles, path),
                ],
                rules: {
                    [IMPORT_BOUNDARIES_RULE]: buildImportBoundariesRule(scopes, aliases),
                },
            };
        });
}

/**
Keep the imports of Node scripts runnable: Node needs full file names, and resolves only package.json imports.
These blocks come after the style and project blocks, so they win for .mjs, .cjs, and Node shebang files.
*/
export function buildNodeScriptBlocks(planned: Pick<PlannedEslintFile, 'session' | 'nodeFiles'>): EslintBlock[] {
    const {
        session: { root, scopes },
        nodeFiles,
    } = planned;
    const paths = scopes.map((scope) => scope.path);
    return scopes.map((scope) => {
        const path = scope.path;
        return {
            files: [
                ...NODE_SCRIPT_PATTERNS.map((pattern) => joinScopeGlob(path, pattern)),
                ...buildNodePatterns(nodeFiles, path),
            ],
            ignores: listNestedScopeGlobs(paths, path),
            settings: { n: { tryExtensions: IMPORT_EXTENSIONS, typescriptExtensionMap: [] } },
            rules: {
                [FILE_EXTENSION_RULE]: ['error', 'always'],
                [IMPORT_BOUNDARIES_RULE]: buildImportBoundariesRule(
                    scopes,
                    readPackageAliases(root, joinScope(path, '')),
                ),
            },
        };
    });
}

/**
Turn the ignored folder globs into the patterns that import-x/ignore matches against resolved module paths, so the
import rules never parse a gitignored bundle or build output.
*/
export function buildImportIgnores(globs: string[]): string[] {
    const patterns: string[] = [];
    for (const glob of globs) {
        if (isGlobExclusion(glob) || !glob.endsWith(FOLDER_CONTENTS)) continue;
        const folder = glob.slice(0, -FOLDER_CONTENTS.length).replace(ANY_DEPTH_PREFIX, '');
        if (folder === '' || picomatch.scan(folder).isGlob) continue;
        const escaped = escapeRegExp(folder).replaceAll('/', () => PATH_SEPARATOR_PATTERN);
        patterns.push(`${PATH_SEPARATOR_PATTERN}${escaped}${PATH_SEPARATOR_PATTERN}`);
    }
    return patterns;
}

export function buildRestrictedImportBlocks(
    planned: Pick<PlannedEslintFile, 'session' | 'eslintFiles'>,
): EslintBlockFields[] {
    return buildScopeOverrideBlocks(listJavascriptScopes(planned.session.scopes), {
        read: ({ settings }) => getTable(settings, 'javascript').banned_imports,
        build: ({ scope, parent, value, ignores }) =>
            parent === undefined && value.length === 0
                ? []
                : [
                      {
                          files: buildScopeFiles(planned.eslintFiles.code, scope.path, ['**/*']),
                          ignores,
                          rules: { 'no-restricted-imports': ['error', { paths: value }] },
                      },
                  ],
    });
}
