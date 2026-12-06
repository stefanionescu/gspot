import { posix } from 'node:path';
import { getTable } from '#cli/settings/tables.ts';
import { JSON_INDENT } from '#cli/config/tools/programs.ts';
import { selectScopePath } from '#cli/repository/scopes.ts';
import { SITE_CONFIGURATION } from '#cli/config/settings/detected.ts';
import { findNearestPackageJson } from '#cli/repository/projects/dependencies.ts';
import { buildHtmlValidateFile } from '#cli/configurations/language/html/generate.ts';
import type { TomlTable, DetectedScopes, ScopeConfigurations } from '#cli/types/settings.ts';
import type { ConfigBuilder, PlannedConfig, DetectedTableBuilder } from '#cli/types/configurations/shared.ts';

import {
    VITEPRESS_CONFIG,
    SITE_BUILD_FOLDERS,
    GENERATED_MARKUP_RULES,
    SITE_HTML_VALIDATE_RULES,
    GENERATED_MARKUP_PACKAGES,
} from '#cli/config/configurations/site.ts';

/**
List the rules that report the markup of a package in GENERATED_MARKUP_PACKAGES when the scope depends on one. The built
pages leave those rules out, because the user does not write that markup.
*/
function listGeneratedMarkupRules(planned: PlannedConfig): readonly string[] {
    const packageJson = findNearestPackageJson(planned.session.repository.dependencyFiles, planned.scope.path);
    const dependencies = packageJson === undefined ? [] : Object.keys(packageJson.dependencies);
    return dependencies.some((name) => GENERATED_MARKUP_PACKAGES.has(name)) ? GENERATED_MARKUP_RULES : [];
}

/**
Set the build folder of a site whose tool writes another folder than the default. VitePress writes into the .vitepress
folder of its root, so the folder that holds the .vitepress folder of its config goes in front.
*/
function buildSiteTable(selection: ScopeConfigurations, { repository, scopes }: DetectedScopes): TomlTable {
    const owner = findNearestPackageJson(repository.dependencyFiles, selection.scopePath);
    const dependencyNames = owner === undefined ? [] : Object.keys(owner.dependencies);
    const [tool, buildFolder] =
        Object.entries(SITE_BUILD_FOLDERS).find(([name]) => dependencyNames.includes(name)) ?? [];
    if (buildFolder === undefined) return {};
    const config =
        tool === 'vitepress'
            ? repository.files
                  .filter(({ path }) => selectScopePath(path, scopes) === selection.scopePath)
                  .find(({ path }) => VITEPRESS_CONFIG.test(path))?.path
            : undefined;
    const folder = config === undefined ? selection.scopePath : posix.dirname(posix.dirname(config));
    return { site: { build_folder: posix.join(posix.relative(selection.scopePath, folder), buildFolder) } };
}

export const SITE_CONFIG_BUILDERS: Readonly<Record<string, ConfigBuilder>> = {
    'site/purgecss-safelist.json': (planned) =>
        JSON.stringify(getTable(planned.scope.settings, 'site').allowed_classes, null, JSON_INDENT),
    'site/html-validate.json': (planned) =>
        buildHtmlValidateFile(planned, SITE_HTML_VALIDATE_RULES, listGeneratedMarkupRules(planned)),
};

export const SITE_TABLE_BUILDERS: Readonly<Record<string, DetectedTableBuilder>> = {
    [SITE_CONFIGURATION]: buildSiteTable,
};
