import { sep } from 'node:path';
import type { Session } from '#cli/types/tools.ts';
import { basename, relative } from 'node:path/posix';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { detectGrammar } from '#cli/parsers/code/grammars.ts';
import { compareScopeDepth } from '#cli/repository/scopes.ts';
import { TSCONFIG_FILE } from '#cli/config/parsers/projects.ts';
import { joinScopeSelector } from '#cli/settings/values/paths.ts';
import type { Config, Configuration } from '#cli/types/manifests.ts';
import { NODE_SHEBANG_TAG } from '#cli/config/configurations/shared.ts';
import { readTsconfigProject } from '#cli/parsers/projects/tsconfig.ts';
import type { PlannedConfig } from '#cli/types/configurations/shared.ts';
import { BASE_RULES } from '#cli/config/configurations/javascript/rules.ts';
import { TYPESCRIPT_CONFIGURATION } from '#cli/config/settings/detected.ts';
import type { Scope, Settings, WrittenScopeTable } from '#cli/types/settings.ts';
import { CODE_LANGUAGES } from '#cli/config/configurations/javascript/projects.ts';
import { listScriptPatterns } from '#cli/configurations/language/javascript/sources.ts';
import { buildRuntimes } from '#cli/configurations/language/javascript/eslint/blocks/runtimes.ts';
import { buildScopeLimitRules } from '#cli/configurations/language/javascript/eslint/blocks/limits.ts';
import { listImportBoundaryFolders } from '#cli/configurations/language/javascript/eslint/blocks/imports.ts';
import { DEFAULT_PROJECT_FILES, BOUNDARY_FOLDERS_CONSTANT } from '#cli/config/configurations/javascript/eslint.ts';

import type {
    EslintRuleOptions,
    PlannedEslintFile,
    ScopeEslintSettings,
} from '#cli/types/configurations/javascript.ts';
import {
    splitGlobs,
    buildFilePatterns,
    buildExtensionGlob,
} from '#cli/configurations/language/javascript/eslint/files.ts';

function listContributingConfigurations(scopes: Scope[], scope: Scope, config: Config): Configuration[] {
    if (config.per_scope) return scope.configurations;
    const every = [scope, ...scopes].flatMap((each) => each.configurations);
    return new Map(every.map((configuration) => [configuration.name, configuration])).values().toArray();
}

function listDefaultProjectFiles(session: Session, projects: string[]): string[] {
    const isDefaultProjectFile = buildPathMatcher([...DEFAULT_PROJECT_FILES]);
    const covered = new Set(
        projects.flatMap((path) => {
            const slash = path.lastIndexOf('/');
            const projectFolder = slash === -1 ? '' : path.slice(0, slash);
            const project = readTsconfigProject(session.root, projectFolder, [], session.cache);
            return [...(project?.projects.values() ?? [])].flatMap(({ fileNames }) =>
                fileNames.map((file) => relative(sep === '/' ? session.root : session.root.split(sep).join('/'), file)),
            );
        }),
    );
    return session.repository.files
        .map(({ path }) => path)
        .filter((path) => isDefaultProjectFile(path) && !covered.has(path));
}

function buildRuleOptions(settings: Settings, scopes: Scope[]): EslintRuleOptions[] {
    const scopesByPath = new Map(scopes.map((scope) => [scope.path, scope]));
    const tables = [
        { table: settings, scopePath: '', path: [] },
        ...[...settings.scopes].map(
            ([scopePath, table], index) => ({ table, scopePath, path: ['scope', index] }) satisfies WrittenScopeTable,
        ),
    ].toSorted((first, second) => compareScopeDepth(first.scopePath, second.scopePath));
    const scopeSettings = tables.flatMap<ScopeEslintSettings>(({ scopePath, table }) => {
        const owner = scopesByPath.get(scopePath);
        const options = table.tools?.eslint;
        return owner === undefined || options === undefined ? [] : { scope: owner, settings: options };
    });
    const scopeOptions = scopeSettings.flatMap(({ scope, settings }): EslintRuleOptions[] =>
        settings.rules === undefined
            ? []
            : [
                  {
                      scopePath: scope.path,
                      ...splitGlobs(['**/*']),
                      rules: settings.rules,
                  },
              ],
    );
    const overrides = scopeSettings.flatMap(({ scope, settings }) =>
        (settings.override ?? []).flatMap(({ paths, rules }) =>
            rules === undefined
                ? []
                : {
                      scopePath: scope.path,
                      ...splitGlobs(paths.map((path) => joinScopeSelector(path, scope.path, 'glob'))),
                      rules,
                  },
        ),
    );
    return [...scopeOptions, ...overrides];
}

export function buildPlannedEslintFile(planned: PlannedConfig): PlannedEslintFile {
    const { session, scope, config } = planned;
    const { settings } = scope;
    const { scopes } = session;
    const repositorySettings = session.settings;
    const { level } = repositorySettings;
    const isRecognized = buildPathMatcher([buildExtensionGlob(...CODE_LANGUAGES)]);
    const nodeScripts = session.repository.files.filter(
        (file) => !isRecognized(file.path) && file.kind === 'source' && file.tags.includes(NODE_SHEBANG_TAG),
    );
    const nodeFiles = nodeScripts.map((file) => file.path);
    const configurations = listContributingConfigurations(scopes, scope, config);
    const eslintFiles = buildFilePatterns({
        components: configurations,
        nodeFiles,
        typescriptNodeFiles: configurations.some(({ name }) => name === TYPESCRIPT_CONFIGURATION)
            ? nodeScripts.filter((file) => detectGrammar(file) === 'typescript').map((file) => file.path)
            : [],
        scopes: scopes.map((each) => ({
            scopePath: each.path,
            tests: each.settings.test_files,
            scripts: listScriptPatterns(each),
        })),
    });
    const limitRules = buildScopeLimitRules(settings);
    const projects = session.repository.files
        .filter((file) => basename(file.path) === TSCONFIG_FILE)
        .map((file) => file.path);
    return {
        session,
        nodeFiles,
        scope,
        projects,
        defaultProjectFiles: listDefaultProjectFiles(session, projects),
        languageRules: { code: { ...BASE_RULES, ...limitRules.code }, javascript: limitRules.javascript },
        blockWriter: {
            cache: session.cache,
            runtimes: buildRuntimes(scopes, session.repository.dependencyFiles),
            rulePrefixes: new Map(
                readConfigurations()
                    .values()
                    .flatMap(({ tools }) => tools)
                    .map((tool) => [tool.installers['npm']?.name ?? tool.name, tool.rule_prefix]),
            ),
            sharedLists: new Map([[JSON.stringify(listImportBoundaryFolders(scopes)), BOUNDARY_FOLDERS_CONSTANT]]),
            allLevelRules: new Set(
                configurations.flatMap((configuration) => [...configuration.eslint.all_level_rules]),
            ),
            level,
            codeFiles: eslintFiles.code,
            ruleOptions: buildRuleOptions(repositorySettings, scopes),
        },
        eslintFiles,
        configurations,
    };
}
