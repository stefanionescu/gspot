import picomatch from 'picomatch';
import { getTable } from '#cli/settings/tables.ts';
import type { Scope } from '#cli/types/settings.ts';
import { JAVASCRIPT_CONFIGURATION } from '#cli/config/settings/detected.ts';
import { PATH_SEPARATOR_PATTERN } from '#cli/config/configurations/language.ts';
import { CODE_LANGUAGES } from '#cli/config/configurations/javascript/projects.ts';
import { readScopeAliases, readPackageAliases } from '#cli/configurations/language/javascript/aliases.ts';
import type { EslintBlock, EslintBlockFields, PlannedEslintFile } from '#cli/types/configurations/javascript.ts';

import {
    listNestedScopeGlobs,
    buildScopeOverrideBlocks,
} from '#cli/configurations/language/javascript/eslint/scopes.ts';
import {
    GLOB_EXCLUSION,
    FOLDER_CONTENTS,
    GLOB_SPECIAL_CHARACTERS,
    REGEXP_SYNTAX_CHARACTERS,
} from '#cli/config/system.ts';
import {
    buildScopeFiles,
    buildNodePatterns,
    buildExtensionGlob,
} from '#cli/configurations/language/javascript/eslint/files.ts';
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
        get: ({ path, settings }) =>
            denoFolders.has(path) ? DENO_IMPORT_EXTENSION : settings.tables.javascript?.import_extension,
        build: ({ scope: { path }, value, ignores }) => {
            if (value === undefined) return [];
            const folder = path.replaceAll(GLOB_SPECIAL_CHARACTERS, (match) => `\\${match}`);
            const scopeFiles = path === '' ? '**/*' : `${folder}/**/*`;
            return [
                {
                    files: [buildExtensionGlob(...CODE_LANGUAGES), ...buildNodePatterns(nodeFiles, path)].map(
                        (pattern) => [scopeFiles, pattern],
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
                            value === 'extensionless' ? ['error', 'always', EXTENSIONLESS_CODE] : ['error', 'always'],
                    },
                },
            ];
        },
    });
}

export function listImportBoundaryFolders(scopes: Scope[]): string[] {
    const scopePaths = scopes
        .map((scope) => scope.path.replaceAll(GLOB_SPECIAL_CHARACTERS, (match) => `\\${match}`))
        .filter((path) => path !== '');
    const boundaries = scopes.flatMap(({ settings }) => settings.tables.javascript?.import_boundaries ?? []);
    return [...new Set([...IMPORT_BOUNDARY_FOLDERS, ...scopePaths, ...boundaries])];
}

export function buildImportBoundariesRule(
    scopes: Scope[],
    aliases: Record<string, string>,
): ['error', { folders: string[]; aliases: Record<string, string>; externals?: string[] }] {
    const externals = [...new Set(scopes.flatMap(({ settings }) => settings.tables.javascript?.externals ?? []))];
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
            const folder = path.replaceAll(GLOB_SPECIAL_CHARACTERS, (match) => `\\${match}`);
            return {
                files: [`${folder}/${buildExtensionGlob(...CODE_LANGUAGES)}`, ...buildNodePatterns(nodeFiles, path)],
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
    return scopes.map((scope) => {
        const path = scope.path;
        const folder = path.replaceAll(GLOB_SPECIAL_CHARACTERS, (match) => `\\${match}`);
        return {
            files: [
                ...NODE_SCRIPT_PATTERNS.map((pattern) => (path === '' ? pattern : `${folder}/${pattern}`)),
                ...buildNodePatterns(nodeFiles, path),
            ],
            ignores: listNestedScopeGlobs(scopes, path),
            settings: { n: { tryExtensions: IMPORT_EXTENSIONS, typescriptExtensionMap: [] } },
            rules: {
                [FILE_EXTENSION_RULE]: ['error', 'always'],
                [IMPORT_BOUNDARIES_RULE]: buildImportBoundariesRule(
                    scopes,
                    readPackageAliases(root, path === '' ? '' : `${path}/`),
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
        if (GLOB_EXCLUSION.test(glob) || !glob.endsWith(FOLDER_CONTENTS)) continue;
        const folder = glob.slice(0, -FOLDER_CONTENTS.length).replace(ANY_DEPTH_PREFIX, '');
        if (folder === '' || picomatch.scan(folder).isGlob) continue;
        const escaped = folder
            .replaceAll(REGEXP_SYNTAX_CHARACTERS, String.raw`\$&`)
            .replaceAll('/', () => PATH_SEPARATOR_PATTERN);
        patterns.push(`${PATH_SEPARATOR_PATTERN}${escaped}${PATH_SEPARATOR_PATTERN}`);
    }
    return patterns;
}

export function buildRestrictedImportBlocks(
    planned: Pick<PlannedEslintFile, 'session' | 'eslintFiles'>,
): EslintBlockFields[] {
    return buildScopeOverrideBlocks(
        planned.session.scopes.filter(({ settings }) => settings.configurations.includes(JAVASCRIPT_CONFIGURATION)),
        {
            get: ({ settings }) => getTable(settings, 'javascript').banned_imports,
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
        },
    );
}
