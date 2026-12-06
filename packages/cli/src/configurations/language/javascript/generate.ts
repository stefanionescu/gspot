import type ts from 'typescript';
import { isUtf8 } from 'node:buffer';
import { join, posix } from 'node:path';
import { setKey } from '#cli/settings/toml/edit.ts';
import type { RunCache } from '#cli/types/system.ts';
import type { Repository } from '#cli/types/repository.ts';
import { readOptionalBytes } from '#cli/system/files/reads.ts';
import { TSCONFIG_FILE } from '#cli/config/parsers/projects.ts';
import { requireModule } from '#cli/system/package/typescript.ts';
import { listTaggedExtensions } from '#cli/repository/files/tags.ts';
import { TYPESCRIPT_TAG } from '#cli/config/configurations/shared.ts';
import { readLoadableTsconfig } from '#cli/parsers/projects/tsconfig.ts';
import type { DetectedTableBuilder } from '#cli/types/configurations/shared.ts';
import { findNearestPackageJson } from '#cli/repository/projects/dependencies.ts';
import type { TomlTable, DetectedScopes, ScopeConfigurations, ImportExtensionStyle } from '#cli/types/settings.ts';

import {
    BUNDLER_PACKAGES,
    TS_SUFFIX_IMPORT,
    IMPORT_EXTENSION_SETTING,
    JAVASCRIPT_CONFIGURATION,
} from '#cli/config/settings/detected.ts';

function detectCompilerStyle(options: ts.CompilerOptions): ImportExtensionStyle | undefined {
    const { ModuleKind, ModuleResolutionKind } = requireModule('typescript');
    if (options.allowImportingTsExtensions === true || options.rewriteRelativeImportExtensions === true) return 'ts';
    if (options.module === ModuleKind.NodeNext || options.moduleResolution === ModuleResolutionKind.NodeNext)
        return 'js';
    return options.moduleResolution === ModuleResolutionKind.Bundler ? 'extensionless' : undefined;
}

function detectImportExtension(
    repository: Repository,
    scopePath: string,
    cache: RunCache,
): ImportExtensionStyle | undefined {
    const path = join(repository.root, scopePath === '' ? TSCONFIG_FILE : `${scopePath}/${TSCONFIG_FILE}`);
    const options = readLoadableTsconfig(repository.root, path, cache)?.options;
    const compilerStyle = options === undefined ? undefined : detectCompilerStyle(options);
    if (compilerStyle !== undefined) return compilerStyle;
    const packageJson = findNearestPackageJson(repository.dependencyFiles, scopePath);
    const dependencyNames = packageJson === undefined ? [] : Object.keys(packageJson.dependencies);
    return dependencyNames.some((name) => BUNDLER_PACKAGES.has(name)) ? 'extensionless' : undefined;
}

function hasTsImports(repository: Repository, scopePath: string, cache: RunCache): boolean {
    const extensions = listTaggedExtensions(TYPESCRIPT_TAG);
    return repository.files
        .filter(
            (file) =>
                file.kind === 'source' &&
                (scopePath === '' || file.path === scopePath || file.path.startsWith(`${scopePath}/`)) &&
                extensions.includes(posix.extname(file.path)),
        )
        .some((file) => {
            const bytes = readOptionalBytes(cache, file.path, file.path);
            return TS_SUFFIX_IMPORT.test(bytes !== undefined && isUtf8(bytes) ? bytes.toString('utf8') : '');
        });
}

function buildImportExtensionTable(
    selection: ScopeConfigurations,
    { repository }: DetectedScopes,
    cache: RunCache,
): TomlTable {
    const style = detectImportExtension(repository, selection.scopePath, cache);
    if (style === undefined) return {};
    const hasFrameworkStyle = selection.configurations.some((configuration) =>
        Object.hasOwn(configuration.defaults, IMPORT_EXTENSION_SETTING),
    );
    const isSuffixRequired = style === 'js' || (style === 'ts' && hasTsImports(repository, selection.scopePath, cache));
    if (hasFrameworkStyle && !isSuffixRequired) return {};
    const table: TomlTable = {};
    setKey(table, IMPORT_EXTENSION_SETTING, style);
    return table;
}

export const JAVASCRIPT_TABLE_BUILDERS: Readonly<Record<string, DetectedTableBuilder>> = {
    [JAVASCRIPT_CONFIGURATION]: buildImportExtensionTable,
};
