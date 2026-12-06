import { listTaggedExtensions } from '#cli/repository/files/tags.ts';
import { buildPathMatcher, includeFolderContents } from '#cli/system/patterns.ts';
import { JAVASCRIPT_TAG, TYPESCRIPT_TAG } from '#cli/config/configurations/shared.ts';
import { listCodePatterns } from '#cli/configurations/language/javascript/sources.ts';
import { NEGATED_EXTGLOB_SEGMENT } from '#cli/config/configurations/javascript/eslint.ts';
import { GLOB_EXCLUDE, GLOB_EXCLUSION, GLOB_SPECIAL_CHARACTERS } from '#cli/config/system.ts';
import { CODE_LANGUAGES, COMPONENT_CONFIGURATIONS } from '#cli/config/configurations/javascript/projects.ts';

import type {
    EslintFiles,
    PathExpressions,
    EslintFileGroups,
    EslintBlockFields,
} from '#cli/types/configurations/javascript.ts';

/**
Build the glob of the files of these languages.

@returns a plain extension for one extension, because picomatch reads a one-item brace as literal text.
*/
export function buildExtensionGlob(...languages: string[]): string {
    const extensions = listTaggedExtensions(...languages).map((extension) => extension.slice(1));
    return extensions.length === 1 ? `**/*.${String(extensions[0])}` : `**/*.{${extensions.join(',')}}`;
}

export function buildFilePatterns(groups: EslintFileGroups): EslintFiles {
    const { scopes, nodeFiles, typescriptNodeFiles } = groups;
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
    const node = nodeFiles
        .filter((path) => !isCovered(path))
        .map((path) => path.replaceAll(GLOB_SPECIAL_CHARACTERS, (match) => `\\${match}`));
    // A Node script that reads as TypeScript takes the parser of typescript-eslint, but stays out of the typed blocks,
    // because tsc refuses a file without an extension.
    const typescriptNode = new Set(
        typescriptNodeFiles.map((path) => path.replaceAll(GLOB_SPECIAL_CHARACTERS, (match) => `\\${match}`)),
    );
    const code = [source, ...components, ...node];
    const typescript = buildExtensionGlob(TYPESCRIPT_TAG);
    const javascript = buildExtensionGlob(JAVASCRIPT_TAG);
    return {
        code,
        typescript: [typescript, ...node.filter((pattern) => typescriptNode.has(pattern))],
        typed: [
            typescript,
            ...selected.map(({ pattern, configuration }): EslintFiles['typed'][number] =>
                (COMPONENT_CONFIGURATIONS as readonly string[]).includes(configuration)
                    ? [pattern, { component: configuration as (typeof COMPONENT_CONFIGURATIONS)[number] }]
                    : pattern,
            ),
        ],
        javascript: [javascript, ...node.filter((pattern) => !typescriptNode.has(pattern))],
        tests: scopes.flatMap(({ scopePath, tests }) => {
            const folder = scopePath.replaceAll(GLOB_SPECIAL_CHARACTERS, (match) => `\\${match}`);
            const scopeFiles = scopePath === '' ? '**/*' : `${folder}/**/*`;
            return buildTestFiles(listCodePatterns(tests), code).map(([test, pattern]) => [test, scopeFiles, pattern]);
        }),
        scripts: scopes.flatMap(({ scopePath, scripts }) => {
            const folder = scopePath.replaceAll(GLOB_SPECIAL_CHARACTERS, (match) => `\\${match}`);
            const scopeFiles = scopePath === '' ? '**/*' : `${folder}/**/*`;
            return scripts.flatMap((script) => code.map((pattern) => [script, scopeFiles, pattern]));
        }),
    };
}

export function buildNodePatterns(paths: string[], scopePath: string): string[] {
    return paths
        .filter((path) => scopePath === '' || path === scopePath || path.startsWith(`${scopePath}/`))
        .map((path) => path.replaceAll(GLOB_SPECIAL_CHARACTERS, (match) => `\\${match}`));
}

export function splitGlobs(patterns: string[]): PathExpressions {
    const included = includeFolderContents(patterns);
    return {
        includes: included.filter((pattern) => !GLOB_EXCLUSION.test(pattern)),
        excludes: included
            .filter((pattern) => GLOB_EXCLUSION.test(pattern))
            .map((pattern) => pattern.replace(GLOB_EXCLUSION, '')),
    };
}

export function buildScopeFiles(
    files: NonNullable<EslintBlockFields['files']>,
    scopePath: string,
    paths: Array<string | string[]>,
): NonNullable<EslintBlockFields['files']> {
    const folder = scopePath.replaceAll(GLOB_SPECIAL_CHARACTERS, (match) => `\\${match}`);
    const scopeFiles = scopePath === '' ? '**/*' : `${folder}/**/*`;
    return files.flatMap((file) =>
        paths.map((path) => [
            ...(Array.isArray(file) ? file : [file]),
            scopeFiles,
            ...(Array.isArray(path) ? path : [path]),
        ]),
    );
}

/**
Write a gspot glob in the form that ESLint matches through minimatch as gspot matches the glob through picomatch. ESLint
reads every leading `!` of a glob as a negation, so a segment that opens with `!(` goes inside `@(` and `)`. picomatch
tests a negated extglob segment with a segment after it as a prefix, and a final `/**` after that segment also matches
no segment. A leading exclusion keeps its `!`.
*/
export function convertToMinimatchGlob(glob: string): string {
    const exclusion = GLOB_EXCLUSION.test(glob) ? GLOB_EXCLUDE : '';
    const segments = glob.replace(GLOB_EXCLUSION, '').split('/');
    const last = segments.length - 1;
    const isFolderTail = segments[last] === '**' && NEGATED_EXTGLOB_SEGMENT.test(segments[last - 1] ?? '');
    const kept = isFolderTail ? segments.slice(0, last) : segments;
    const converted = kept.map((segment, index) => {
        const body = NEGATED_EXTGLOB_SEGMENT.exec(segment)?.groups?.['body'];
        if (body === undefined) return segment.startsWith('!(') ? `@(${segment})` : segment;
        return index < last ? `@(!(@(${body})*))` : `@(${segment})`;
    });
    return `${exclusion}${converted.join('/')}${isFolderTail ? '{,/**}' : ''}`;
}

export function buildTestFiles(tests: string[], code: string[]): Array<[string, string]> {
    return tests.flatMap((test) => code.map((pattern): [string, string] => [test, pattern]));
}
