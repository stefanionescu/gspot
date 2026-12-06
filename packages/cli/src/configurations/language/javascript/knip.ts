import { posix } from 'node:path';
import { getTable } from '#cli/settings/tables.ts';
import type { RunCache } from '#cli/types/system.ts';
import { compareText } from '#cli/system/text/order.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import { JSON_INDENT } from '#cli/config/tools/programs.ts';
import { listDistinctTools } from '#cli/manifests/tools.ts';
import { selectScopePath } from '#cli/repository/scopes.ts';
import { readTrackedText } from '#cli/system/files/reads.ts';
import type { Scope, Settings } from '#cli/types/settings.ts';
import { isConfigurationSelected } from '#cli/settings/scopes.ts';
import { joinScopeSelector } from '#cli/settings/values/paths.ts';
import { listApplicableTables } from '#cli/settings/values/written.ts';
import { listCommandWords } from '#cli/repository/setup/command-words.ts';
import { JAVASCRIPT_CONFIGURATION } from '#cli/config/settings/detected.ts';
import { listWorkspaceMembers } from '#cli/repository/projects/workspaces.ts';
import { listCodePatterns } from '#cli/configurations/language/javascript/sources.ts';
import { MISE_TASK_FOLDERS, COMMAND_SEPARATORS } from '#cli/config/repository/setup.ts';
import type { ConfigBuilder, PlannedConfig } from '#cli/types/configurations/shared.ts';
import { GLOB_EXCLUDE, GLOB_EXCLUSION, GLOB_SPECIAL_CHARACTERS } from '#cli/config/system.ts';
import { convertIgnoreSections, listCheckIgnoreSections } from '#cli/configurations/ignores.ts';

import {
    KNIP_CHECK,
    PACKAGE_RUNNERS,
    HIDDEN_FILE_GLOB,
    KNIP_ESLINT_CONFIG,
    KNIP_IGNORED_DEPENDENCIES,
    KNIP_JAVASCRIPT_ENTRY_FILES,
} from '#cli/config/configurations/javascript/projects.ts';

function buildScopePattern(pattern: string, scopePath: string): string | undefined {
    const sign = GLOB_EXCLUSION.test(pattern) ? GLOB_EXCLUDE : '';
    const source = pattern.replace(GLOB_EXCLUSION, '');
    if (scopePath === '' || source.startsWith('**/')) return pattern;
    const folder = scopePath.replaceAll(GLOB_SPECIAL_CHARACTERS, (match) => `\\${match}`);
    return source.startsWith(`${folder}/`) ? `${sign}${source.slice(folder.length + 1)}` : undefined;
}

function selectEntryFiles(settings: Settings, scopes: Scope[], scopePath: string): string[] {
    const authored = listApplicableTables(settings, scopePath).flatMap(({ table, scopePath: tableScopePath = '' }) =>
        (table.javascript?.entry_files ?? []).map((pattern) => joinScopeSelector(pattern, tableScopePath, 'glob')),
    );
    const nearest = scopes
        .filter((each) => each.path === selectScopePath(scopePath, scopes))
        .flatMap((scope) => [
            ...(isConfigurationSelected([scope], JAVASCRIPT_CONFIGURATION) ? KNIP_JAVASCRIPT_ENTRY_FILES : []).map(
                (pattern) => joinScopeSelector(pattern, scopePath, 'glob'),
            ),
            ...listCodePatterns(scope.settings.test_files),
            ...(scope.settings.tables.javascript?.script_files ?? []),
            ...(scopePath === '' ? [KNIP_ESLINT_CONFIG] : []),
        ]);
    const entries = new Set([...authored, ...nearest]);
    return [...entries].flatMap((entry) => buildScopePattern(entry, scopePath) ?? []);
}

function buildWorkspaces(cache: RunCache, settings: Settings, scopes: Scope[]) {
    const selected = scopes.filter(({ settings: scopeSettings }) =>
        scopeSettings.configurations.includes(JAVASCRIPT_CONFIGURATION),
    );
    const paths = [...new Set(['', ...listWorkspaceMembers(cache)])];
    return Object.fromEntries(
        paths.map((path) => {
            const workspace = selected.find((each) => each.path === path);
            const ignored =
                workspace === undefined
                    ? undefined
                    : getTable(workspace.settings, 'javascript').allowed_unused_dependencies;
            return [
                path === '' ? '.' : path,
                {
                    entry: selectEntryFiles(settings, scopes, path),
                    ...(path !== '' && ignored !== undefined && { ignoreDependencies: ignored }),
                },
            ];
        }),
    );
}

function findRunPackage(words: string[], index: number): string | undefined {
    const subcommands = PACKAGE_RUNNERS[words[index] ?? ''];
    if (subcommands === undefined) return undefined;
    const hasSubcommand = subcommands.length > 0;
    return hasSubcommand && !subcommands.includes(words[index + 1] ?? '')
        ? undefined
        : words.slice(index + 1 + Number(hasSubcommand)).find((word) => !word.startsWith('-'));
}

function listRunPackages(text: string): string[] {
    const words = listCommandWords(text);
    return words.flatMap((_word, index) => {
        const target = findRunPackage(words, index);
        if (target === undefined) return [];
        const separator = target.indexOf('@', 1);
        return [separator === -1 ? target : target.slice(0, separator)];
    });
}

function listFileTaskPackages(planned: PlannedConfig, dependencyNames: Set<string>): string[] {
    const { files } = planned.session.repository;
    const isFileTask = buildPathMatcher(MISE_TASK_FOLDERS.map((folder) => `**/${folder}/**`));
    const names = files
        .filter((file) => file.kind === 'source' && isFileTask(file.path))
        .flatMap((file) => listRunPackages(readTrackedText(planned.session.cache, file.path)));
    return [...new Set(names)]
        .filter((name) => dependencyNames.has(name))
        .toSorted((left, right) => compareText(left, right));
}

function buildKnipFile(planned: PlannedConfig): string {
    const { scope } = planned;
    const { scopes, toolConfigurations: configurations } = planned.session;
    const { settings, cache, startRunner } = planned.session;
    const options = getTable(scope.settings, 'javascript');
    const scanner = getTable(scope.settings, 'dependencies').bun_scanner;
    const ignoredGlobs = convertIgnoreSections(
        [...planned.ignoreSections, ...listCheckIgnoreSections(planned.scope.settings, KNIP_CHECK)],
        'file-glob',
    ).flatMap(({ patterns }) => patterns);
    const { dependencyFiles } = planned.session.repository;
    const dependencyNames = new Set(dependencyFiles.flatMap((file) => Object.keys(file.dependencies)));
    const scriptWords = new Set(
        dependencyFiles.flatMap((file) => file.scripts ?? []).flatMap((script) => script.split(COMMAND_SEPARATORS)),
    );
    const tools = listDistinctTools(configurations);
    const toolBinaries = [
        ...tools.filter((tool) => tool.kind !== 'package').map((tool) => tool.name),
        startRunner.name,
    ];
    const importedPackages = tools
        .filter((tool) => tool.kind === 'package')
        .flatMap((tool) => tool.installers['npm']?.name ?? [])
        .filter((name) => !dependencyNames.has(name));
    const workspaces = buildWorkspaces(cache, settings, scopes);
    const externals = [
        ...new Set(scopes.flatMap(({ settings: scopeSettings }) => scopeSettings.tables.javascript?.externals ?? [])),
    ];
    return JSON.stringify(
        {
            ignore: listCodePatterns(ignoredGlobs).filter(
                (pattern) => pattern !== KNIP_ESLINT_CONFIG && !HIDDEN_FILE_GLOB.test(posix.basename(pattern)),
            ),
            ignoreDependencies: [
                ...new Set([
                    ...KNIP_IGNORED_DEPENDENCIES,
                    ...importedPackages,
                    ...(scanner === undefined ? [] : [scanner]),
                    ...options.allowed_unused_dependencies,
                    ...listFileTaskPackages(planned, dependencyNames),
                ]),
            ],
            ignoreBinaries: [...new Set(toolBinaries).intersection(scriptWords)],
            ...(planned.level !== 'all' && { ignoreExportsUsedInFile: true }),
            ...(externals.length > 0 && { ignoreUnresolved: externals }),
            workspaces,
        },
        null,
        JSON_INDENT,
    );
}

export const KNIP_CONFIG_BUILDERS: Readonly<Record<string, ConfigBuilder>> = {
    'javascript/knip.json': buildKnipFile,
};
