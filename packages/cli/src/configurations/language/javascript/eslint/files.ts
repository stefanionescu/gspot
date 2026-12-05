import { isInFolder } from '#cli/system/paths.ts';
import { joinScopeGlob } from '#cli/repository/scopes.ts';
import { listTaggedExtensions } from '#cli/repository/files/tags.ts';
import { JAVASCRIPT_TAG, TYPESCRIPT_TAG } from '#cli/config/configurations/shared.ts';
import { listCodePatterns } from '#cli/configurations/language/javascript/sources.ts';
import { LEADING_NEGATED_EXTGLOB } from '#cli/config/configurations/javascript/eslint.ts';
import { CODE_LANGUAGES, COMPONENT_CONFIGURATIONS } from '#cli/config/configurations/javascript/projects.ts';

import type {
    EslintFiles,
    PathExpressions,
    EslintFileGroups,
    EslintBlockFields,
} from '#cli/types/configurations/javascript.ts';
import {
    escapeGlob,
    isGlobExclusion,
    buildPathMatcher,
    stripGlobExclusion,
    includeFolderContents,
} from '#cli/system/patterns.ts';

/**
Build the glob of the files of these languages.

@returns a plain extension for one extension, because picomatch reads a one-item brace as literal text.
*/
export function buildExtensionGlob(...languages: string[]): string {
    const extensions = listTaggedExtensions(...languages).map((extension) => extension.slice(1));
    return extensions.length === 1 ? `**/*.${String(extensions[0])}` : `**/*.{${extensions.join(',')}}`;
}

export function buildFilePatterns(groups: EslintFileGroups): EslintFiles {
    const { scopes, nodeFiles } = groups;
    const source = buildExtensionGlob(...CODE_LANGUAGES);
    const codeExtensions = listTaggedExtensions(...CODE_LANGUAGES);
    const selected = groups.components.flatMap(({ name, tools }) =>
        tools
            .flatMap(({ eslint }) => eslint?.extensions ?? [])
            .filter((extension) => !codeExtensions.includes(extension))
            .map((extension) => ({ pattern: `**/*${extension}`, configuration: name })),
    );
    const components = selected.map(({ pattern }) => pattern);
    const isCovered = buildPathMatcher([source, ...components]);
    const node = nodeFiles.filter((path) => !isCovered(path)).map((path) => escapeGlob(path));
    const code = [source, ...components, ...node];
    const typescript = buildExtensionGlob(TYPESCRIPT_TAG);
    const javascript = buildExtensionGlob(JAVASCRIPT_TAG);
    return {
        code,
        typescript: [typescript],
        typed: [
            typescript,
            ...selected.map(({ pattern, configuration }): EslintFiles['typed'][number] =>
                (COMPONENT_CONFIGURATIONS as readonly string[]).includes(configuration)
                    ? [pattern, { component: configuration as (typeof COMPONENT_CONFIGURATIONS)[number] }]
                    : pattern,
            ),
        ],
        javascript: [javascript, ...node],
        tests: scopes.flatMap(({ scopePath, tests }) =>
            buildTestFiles(listCodePatterns(tests), code).map(([test, pattern]) => [
                test,
                joinScopeGlob(scopePath, '**/*'),
                pattern,
            ]),
        ),
        scripts: scopes.flatMap(({ scopePath, scripts }) =>
            scripts.flatMap((script) => code.map((pattern) => [script, joinScopeGlob(scopePath, '**/*'), pattern])),
        ),
    };
}

export function buildNodePatterns(paths: string[], scopePath: string): string[] {
    return paths.filter((path) => isInFolder(path, scopePath)).map((path) => escapeGlob(path));
}

export function splitGlobs(patterns: string[]): PathExpressions {
    const included = includeFolderContents(patterns);
    return {
        includes: included.filter((pattern) => !isGlobExclusion(pattern)),
        excludes: included.filter((pattern) => isGlobExclusion(pattern)).map((pattern) => stripGlobExclusion(pattern)),
    };
}

/**
ESLint reads every leading `!` of a files entry as a negation, also the `!` that opens an extglob such as
`!(scripts)/**`. The first segment of such a glob goes inside `@(` and `)`, which ESLint reads as that extglob.
*/
export function convertToEslintGlob(glob: string): string {
    return glob.replace(LEADING_NEGATED_EXTGLOB, '@($&)');
}

export function buildScopeFiles(
    files: NonNullable<EslintBlockFields['files']>,
    scopePath: string,
    paths: Array<string | string[]>,
): NonNullable<EslintBlockFields['files']> {
    return files.flatMap((file) =>
        paths.map((path) => [
            ...(Array.isArray(file) ? file : [file]),
            joinScopeGlob(scopePath, '**/*'),
            ...(Array.isArray(path) ? path : [path]).map((glob) => convertToEslintGlob(glob)),
        ]),
    );
}

export function buildTestFiles(tests: string[], code: string[]): Array<[string, string]> {
    return tests.flatMap((test) => code.map((pattern): [string, string] => [test, pattern]));
}
