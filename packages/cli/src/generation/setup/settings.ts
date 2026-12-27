import { joinTables } from '#cli/system/tables.ts';
import { openRunCache } from '#cli/system/cache.ts';
import { overlayTable } from '#cli/settings/toml/edit.ts';
import { buildSettingsText } from '#cli/settings/toml/text.ts';
import { stripDefaults } from '#cli/generation/setup/defaults.ts';
import { LEADING_COMMENTS } from '#cli/config/generation/setup.ts';
import { SETTINGS_PREFACE_LINES } from '#cli/config/settings/file.ts';
import { readScopeFormat } from '#cli/generation/setup/format/prettier.ts';
import { leaveOutUnreadSettings } from '#cli/generation/setup/template.ts';
import type { InitOptions, SettingsDraft } from '#cli/types/generation.ts';
import type { DetectedTableBuilder } from '#cli/types/configurations/shared.ts';
import type { Repository, ProposedConfigurations } from '#cli/types/repository.ts';
import { SITE_TABLE_BUILDERS } from '#cli/configurations/framework/site/generate.ts';
import { SWIFT_TABLE_BUILDERS } from '#cli/configurations/language/swift/generate.ts';
import type { TomlTable, DetectedScopes, ScopeConfigurations } from '#cli/types/settings.ts';
import { OPENAPI_TABLE_BUILDERS } from '#cli/configurations/infrastructure/openapi/generate.ts';
import { JAVASCRIPT_TABLE_BUILDERS } from '#cli/configurations/language/javascript/generate.ts';
import { CLOUDFLARE_TABLE_BUILDERS } from '#cli/configurations/platform/cloudflare/generate.ts';
import { isConfigurationSelected, selectConfigurationsForScope } from '#cli/settings/scopes.ts';
import { TRANSLATIONS_TABLE_BUILDERS } from '#cli/configurations/library/translations/generate.ts';

// Init writes the detected tables of a scope in this order. A builder writes each path relative to its scope, because
// mergeTable joins the scope path to each path that a scope table sets.
const DETECTED_TABLE_BUILDERS = joinTables<DetectedTableBuilder>([
    SWIFT_TABLE_BUILDERS,
    OPENAPI_TABLE_BUILDERS,
    CLOUDFLARE_TABLE_BUILDERS,
    TRANSLATIONS_TABLE_BUILDERS,
    SITE_TABLE_BUILDERS,
    JAVASCRIPT_TABLE_BUILDERS,
]);

function buildSettingsTable(draft: SettingsDraft, repository: Repository): TomlTable {
    const selected = {
        configurations: draft.configurations,
        removed_configurations: {},
        scopes: new Map(draft.scopes.map((scope) => [scope.path, { ...scope, removed_configurations: {} }])),
    };
    const scopeConfigurations = ['', ...selected.scopes.keys()].map((scopePath) => ({
        scopePath,
        configurations: selectConfigurationsForScope(selected, scopePath),
    }));
    const detected = buildDetectedTables(scopeConfigurations, { repository, scopes: draft.scopes });
    const tables = new Map(
        scopeConfigurations.map((selection) => [
            selection.scopePath,
            { ...detected.get(selection.scopePath), ...readScopeFormat(selection, draft, repository) },
        ]),
    );
    const scope = draft.scopes.map(({ path, configurations }) => ({ path, configurations, ...tables.get(path) }));
    return overlayTable(draft.template === undefined ? {} : structuredClone(draft.template.table), {
        ...(draft.level !== undefined && { level: draft.level }),
        configurations: draft.configurations,
        ...tables.get(''),
        ...draft.carried,
        ...(scope.length > 0 && { scope }),
    });
}

export function buildDetectedTables(
    selections: ScopeConfigurations[],
    detected: DetectedScopes,
): Map<string, TomlTable> {
    const cache = openRunCache(detected.repository.root);
    const builders = Object.entries(DETECTED_TABLE_BUILDERS);
    return new Map(
        selections.map((selection) => [
            selection.scopePath,
            Object.fromEntries(
                builders
                    .filter(([name]) => isConfigurationSelected([selection], name))
                    .flatMap(([, build]) => Object.entries(build(selection, detected, cache))),
            ),
        ]),
    );
}

export function buildInitSettings(draft: SettingsDraft, repository: Repository): string {
    const document = buildSettingsTable(draft, repository);
    delete document['ci'];
    return `${SETTINGS_PREFACE_LINES.join('\n')}\n${buildSettingsText(draft.base, stripDefaults(document))}`;
}

export function buildSettingsDraft(
    configurations: ProposedConfigurations,
    options: Pick<InitOptions, 'level' | 'template'>,
    {
        prettierScripts,
        formatSources,
        repositoryPaths,
    }: Pick<SettingsDraft, 'prettierScripts' | 'formatSources' | 'repositoryPaths'>,
): SettingsDraft {
    const scopes = configurations.scopes.filter((scope) => scope.path !== '');
    const template =
        options.template === undefined ? undefined : leaveOutUnreadSettings(options.template, configurations);
    return {
        base: template?.text.replace(LEADING_COMMENTS, '') ?? '',
        configurations: configurations.rootNames,
        scopes: scopes.map((scope) => ({
            ...scope,
            configurations: configurations.scopeConfigurations.get(scope.path) ?? [],
        })),
        level: options.level,
        template,
        prettierScripts,
        formatSources,
        repositoryPaths,
    };
}
