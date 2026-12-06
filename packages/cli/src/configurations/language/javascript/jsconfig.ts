import { getTable } from '#cli/settings/tables.ts';
import { getExtension } from '#cli/system/paths.ts';
import { findValueAt } from '#cli/system/tables.ts';
import { sep, join, dirname, relative } from 'node:path';
import { JSON_INDENT } from '#cli/config/tools/programs.ts';
import { selectScopePath } from '#cli/repository/scopes.ts';
import type { ParsedTsconfig } from '#cli/types/parsers.ts';
import { convertToGlobs } from '#cli/configurations/ignores.ts';
import { JSCONFIG_FILE, TSCONFIG_FILE } from '#cli/config/parsers/projects.ts';
import { GLOB_EXCLUSION, DECLARATION_EXTENSIONS } from '#cli/config/system.ts';
import { readTsconfig, readLoadableTsconfig } from '#cli/parsers/projects/tsconfig.ts';
import type { ConfigBuilder, PlannedConfig } from '#cli/types/configurations/shared.ts';
import { JAVASCRIPT_TAG, STANDALONE_OPTIONS } from '#cli/config/configurations/shared.ts';

import {
    JAVASCRIPT_OPTIONS,
    JAVASCRIPT_EXTENSIONS,
    CONFIG_FOLDER_TEMPLATE,
    SOURCE_SELECTION_FIELDS,
    JAVASCRIPT_IGNORED_GLOBS,
    JAVASCRIPT_BUNDLED_IMPORTS,
} from '#cli/config/configurations/javascript/projects.ts';

function buildExtendedExclude(
    planned: PlannedConfig,
    paths: { owner: string; ignoredGlobs: string[] },
    authored: ParsedTsconfig,
): string[] {
    const { root, cache } = planned.session;
    const generatedFolder = join(root, dirname(planned.targetPath));
    const chain = [paths.owner, ...authored.extendedTsconfigFiles];
    const declaring = chain
        .map((file) => ({
            file,
            exclude: findValueAt(file === paths.owner ? authored.raw : readLoadableTsconfig(root, file, cache)?.raw, [
                'exclude',
            ]),
        }))
        .find(({ exclude }) => Array.isArray(exclude));
    const inherited = Array.isArray(declaring?.exclude)
        ? declaring.exclude.map((excluded) => {
              // TypeScript reads ${configDir} as the folder of the tsconfig in use, here the one that the jsconfig extends.
              const text = String(excluded);
              const excludedPath = CONFIG_FOLDER_TEMPLATE.test(text)
                  ? join(dirname(paths.owner), text.replace(CONFIG_FOLDER_TEMPLATE, ''))
                  : join(dirname(declaring.file), text);
              const relativePath = relative(generatedFolder, excludedPath);
              return sep === '/' ? relativePath : relativePath.split(sep).join('/');
          })
        : [];
    return [...paths.ignoredGlobs, ...inherited];
}

function listTrackedDeclarationFiles(planned: PlannedConfig, authored: ParsedTsconfig): string[] {
    const { root } = planned.session;
    const tracked = new Set(planned.session.repository.files.map((file) => file.path));
    const generatedFolder = join(root, dirname(planned.targetPath));
    return authored.fileNames
        .filter((path) => {
            if (!DECLARATION_EXTENSIONS.includes(getExtension(path))) return false;
            const repositoryPath = relative(root, path);
            return tracked.has(sep === '/' ? repositoryPath : repositoryPath.split(sep).join('/'));
        })
        .map((path) => {
            const relativePath = relative(generatedFolder, path);
            return sep === '/' ? relativePath : relativePath.split(sep).join('/');
        });
}

function hasExtensionlessSources(planned: PlannedConfig, importStyle: string): boolean {
    const { repository, scopes } = planned.session;
    return (
        importStyle === 'extensionless' &&
        repository.files
            .filter((file) => selectScopePath(file.path, scopes) === planned.scope.path)
            .some((file) => file.kind === 'source' && file.tags.includes(JAVASCRIPT_TAG))
    );
}

function isAuthoredSelection(authored: ParsedTsconfig | undefined, jsconfig: ParsedTsconfig | undefined): boolean {
    if (authored === undefined) return false;
    const { allowJs, checkJs } = authored.options;
    const isJavascriptProject = jsconfig !== undefined || allowJs === true || checkJs === true;
    return (
        isJavascriptProject && SOURCE_SELECTION_FIELDS.some((field) => findValueAt(authored.raw, [field]) !== undefined)
    );
}

/**
Find the paths from the folder of the generated jsconfig to the root of the repository and to the scope folder, each
with a trailing slash.
*/
function findGeneratedPrefixes(target: string, scopePath: string): { rootPrefix: string; scopePrefix: string } {
    const rootRelativePath = relative(dirname(target), '.');
    const scopeRelativePath = relative(dirname(target), scopePath);
    return {
        rootPrefix: `${sep === '/' ? rootRelativePath : rootRelativePath.split(sep).join('/')}/`,
        scopePrefix: `${sep === '/' ? scopeRelativePath : scopeRelativePath.split(sep).join('/')}/`,
    };
}

function buildJsconfigFile(planned: PlannedConfig): string {
    const { root, cache } = planned.session;
    const scopePath = planned.scope.path;
    const importStyle = getTable(planned.scope.settings, 'javascript').import_extension;
    const ignoredGlobs = convertToGlobs(
        planned.ignoreSections
            // tsc cannot state an exception, so a section of an [[ignore]] record with an exclusion path stays out. tsc
            // then reads the files of the record, and gspot's matcher drops their findings after the run.
            .filter(
                (section) => section.key !== 'settings' || !section.patterns.some((path) => GLOB_EXCLUSION.test(path)),
            )
            .filter((section) => planned.level !== 'all' || section.key !== 'build'),
    );
    const { rootPrefix, scopePrefix } = findGeneratedPrefixes(planned.targetPath, scopePath);
    const excluded = [...new Set([...ignoredGlobs, ...JAVASCRIPT_IGNORED_GLOBS])]
        .filter((path) => !GLOB_EXCLUSION.test(path))
        .flatMap((path) => {
            if (path.startsWith('**/')) return [`${scopePrefix}${path}`];
            return scopePath === '' || path.startsWith(`${scopePath}/`) ? [`${rootPrefix}${path}`] : [];
        });
    // No check reports a jsconfig.json that fails to load, so this read stops the command with the error.
    const jsconfigOwner = readTsconfig(root, join(root, scopePath, JSCONFIG_FILE), cache);
    const owner = jsconfigOwner === undefined ? TSCONFIG_FILE : JSCONFIG_FILE;
    const authored = jsconfigOwner ?? readLoadableTsconfig(root, join(root, scopePath, owner), cache);
    const compilerOptions: Record<string, unknown> = {
        ...JAVASCRIPT_OPTIONS,
        jsx: STANDALONE_OPTIONS.jsx,
        noImplicitAny: planned.level === 'all',
    };
    const jsconfig: Record<string, unknown> = { compilerOptions };
    const isExtensionless = hasExtensionlessSources(planned, importStyle);
    const hasSourceSelection = isAuthoredSelection(authored, jsconfigOwner);
    if (!hasSourceSelection)
        jsconfig['include'] = JAVASCRIPT_EXTENSIONS.map((extension) => `${scopePrefix}**/*.${extension}`);
    if (authored === undefined) {
        Object.assign(compilerOptions, STANDALONE_OPTIONS, isExtensionless ? JAVASCRIPT_BUNDLED_IMPORTS : {});
        jsconfig['exclude'] = excluded;
        return JSON.stringify(jsconfig, null, JSON_INDENT);
    }
    jsconfig['extends'] = `${scopePrefix}${owner}`;
    if (authored.options.jsx !== undefined) delete compilerOptions['jsx'];
    jsconfig['exclude'] = buildExtendedExclude(
        planned,
        { owner: join(root, scopePath, owner), ignoredGlobs: excluded },
        authored,
    );
    if (jsconfigOwner === undefined) jsconfig['files'] = listTrackedDeclarationFiles(planned, authored);
    return JSON.stringify(jsconfig, null, JSON_INDENT);
}

export const JSCONFIG_CONFIG_BUILDERS: Readonly<Record<string, ConfigBuilder>> = {
    'javascript/jsconfig.json': buildJsconfigFile,
};
