import { isInFolder } from '#cli/system/paths.ts';
import { findValueAt } from '#cli/system/tables.ts';
import { ROOT_RUNS } from '#cli/config/manifests.ts';
import { LIMIT_CHECKS } from '#cli/manifests/limits.ts';
import { isScopeCovered } from '#cli/repository/scopes.ts';
import { buildFilenameMatcher } from '#cli/system/patterns.ts';
import { isSettingEmpty } from '#cli/settings/values/written.ts';
import type { Level, Scope, Settings } from '#cli/types/settings.ts';
import type { Tool, Check, ConfigFile } from '#cli/types/manifests.ts';
import type { Repository, TrackedFile } from '#cli/types/repository.ts';
import { hostPlatform, findMissingBuild } from '#cli/manifests/tools.ts';
import { LOCAL_RULES_SETTING, LOCAL_RULE_EXTENSION } from '#cli/config/engine.ts';
import { findNearestPackageJson } from '#cli/repository/projects/dependencies.ts';
import type { Skip, PlannedCheck, SettingReader, ScopePlanContext } from '#cli/types/engine.ts';

function findDependencySkip(
    dependencies: string[] | undefined,
    scopePath: string,
    dependencyFiles: Repository['dependencyFiles'],
): Skip | undefined {
    if (dependencies === undefined) return undefined;
    const owner = findNearestPackageJson(dependencyFiles, scopePath);
    const dependencyNames = owner === undefined ? [] : Object.keys(owner.dependencies);
    return dependencies.some((name) => dependencyNames.includes(name))
        ? undefined
        : { cause: 'condition', note: `Needs a project dependency: ${dependencies.join(', ')}.` };
}

function findSourceFileSkip(
    { scopePath, files }: { scopePath: string; files: Repository['files'] },
    isAccepted: (file: TrackedFile) => boolean,
    note: string,
): Skip | undefined {
    const hasFile = files.some(
        (file) => file.kind === 'source' && isInFolder(file.path, scopePath) && isAccepted(file),
    );
    return hasFile ? undefined : { cause: 'condition', note };
}

function findConditionSkip(planned: PlannedCheck, repository: Repository): Skip | undefined {
    const { dependencies, filenames, tags } = { ...planned.check.when };
    const search = { scopePath: planned.scope.path, files: repository.files };
    const isNamed = buildFilenameMatcher(filenames ?? []);
    return (
        findDependencySkip(dependencies, search.scopePath, repository.dependencyFiles) ??
        (filenames === undefined
            ? undefined
            : findSourceFileSkip(
                  search,
                  (file) => isNamed(file.path),
                  `Needs a file named ${new Intl.ListFormat('en', { type: 'disjunction' }).format(filenames)} in this scope.`,
              )) ??
        (tags === undefined
            ? undefined
            : findSourceFileSkip(
                  search,
                  (file) => file.tags.some((tag) => tags.includes(tag)),
                  `Needs files marked ${new Intl.ListFormat('en', { type: 'disjunction' }).format(tags)} in this scope.`,
              ))
    );
}

function findIgnoreSkip(scope: Scope, check: Check): Skip | undefined {
    const ignored = scope.settings.ignores
        .filter((ignore) => ignore.check === check.id || (ignore.check === undefined && check.secret_scan !== true))
        .find(
            (ignore) =>
                ignore.rule === undefined && (ignore.paths === undefined || isScopeCovered(ignore.paths, scope.path)),
        );
    return ignored === undefined
        ? undefined
        : { cause: 'ignore', note: `An ignore in gspot.toml turns it off: ${ignored.reason}` };
}

function findLocalRulesSkip(settings: Settings, scope: Scope, check: Check): Skip | undefined {
    const tool = check.when?.config_file;
    if (tool === undefined) return undefined;
    const isSelected = listLocalRuleConfigs(scope, settings.level, tool).length > 0;
    return isSelected || !isSettingEmpty(scope.settings.valuesByKey[LOCAL_RULES_SETTING])
        ? undefined
        : { cause: 'setting', note: `No selected configuration or ${LOCAL_RULES_SETTING} supplies local rules.` };
}

function findConfigurationSkip(scope: Scope, check: Check, scopes: readonly Scope[] = [scope]): Skip | undefined {
    const configuration = check.when?.configuration;
    const selected = check.runs === 'once' ? scopes : [scope];
    if (configuration === undefined || selected.some(({ settings }) => settings.configurations.includes(configuration)))
        return undefined;
    return { cause: 'condition', note: `Needs the ${configuration} configuration, which this scope does not select.` };
}

/**
List the checks that read a setting, each with what turns it off. The limit readers read a key of `limits`, and the
checks of the configuration that names any other key read it.
*/
function listReaderSkips(
    settings: Settings,
    scope: Scope,
    key: string,
): Array<{ check: string; skip: Skip | undefined }> {
    const isLimit = key.startsWith('limits.');
    const readers = isLimit
        ? listLimitReaders(scope, key)
        : (scope.configurations.find((configuration) => key.startsWith(`${configuration.name}.`))?.checks ?? []);
    return readers.map((check) => {
        if (isLimit && settings.level !== 'all') {
            return { check: check.id, skip: { cause: 'level', note: `Level ${settings.level} turns it off.` } };
        }
        // The skip that the setting itself causes through the `when` record of the check stays out: a `setting` that
        // names it, or a `config_file` that waits for local rules when it is the local rules setting.
        const { setting, config_file: configFile, ...conditions } = { ...check.when };
        return {
            check: check.id,
            skip: findSettingsSkip(settings, scope, {
                ...check,
                when: {
                    ...conditions,
                    ...(setting !== undefined && setting !== key && { setting }),
                    ...(configFile !== undefined && key !== LOCAL_RULES_SETTING && { config_file: configFile }),
                },
            }),
        };
    });
}

/**
List the selected checks that read a key of `limits`: `limits.<limit>` for every language, `limits.<language>.<limit>`
for one.
*/
function listLimitReaders(scope: Scope, key: string): Check[] {
    const checks = scope.configurations.flatMap((configuration) => configuration.checks);
    return LIMIT_CHECKS.filter((reader) =>
        reader.limits.some(
            (limit) =>
                key === `limits.${limit}` || reader.languages.some((language) => key === `limits.${language}.${limit}`),
        ),
    ).flatMap((reader) => checks.find((check) => check.id === reader.check) ?? []);
}

/**
List the rule files that the selected configurations of a scope ship for a tool at a level.
*/
export function listLocalRuleConfigs(scope: Scope, level: Level, tool: string): ConfigFile[] {
    return scope.configurations.flatMap((configuration) =>
        configuration.configs.filter(
            (file) =>
                file.tool.includes(tool) &&
                file.path.endsWith(LOCAL_RULE_EXTENSION) &&
                (file.level !== 'all' || level === 'all'),
        ),
    );
}

export function findSystemSkip(check: Check, tool: Tool | undefined): Skip | undefined {
    const operatingSystems: readonly string[] | undefined = check.operating_systems;
    if (operatingSystems !== undefined && !operatingSystems.includes(hostPlatform)) {
        const systemList = new Intl.ListFormat('en', { type: 'conjunction' }).format(operatingSystems);
        return {
            cause: 'system',
            note: `Runs on ${systemList} only, and this machine runs ${hostPlatform}.`,
        };
    }
    if (tool === undefined) return undefined;
    const missing = findMissingBuild(tool);
    return missing === undefined ? undefined : { cause: 'system', note: `${tool.name} has no ${missing} build.` };
}

export function findSettingsSkip(
    settings: Settings,
    scope: Scope,
    check: Check,
    scopes?: readonly Scope[],
): Skip | undefined {
    if (settings.level !== 'all' && check.level !== 'basic')
        return { cause: 'level', note: `Level ${settings.level} turns it off.` };
    const unselected = findConfigurationSkip(scope, check, scopes);
    if (unselected !== undefined) return unselected;
    const ignored = findIgnoreSkip(scope, check);
    if (ignored !== undefined) return ignored;
    const ruleFiles = findLocalRulesSkip(settings, scope, check);
    if (ruleFiles !== undefined) return ruleFiles;
    const setting = findEmptySetting(settings, scope, check);
    return setting === undefined ? undefined : { cause: 'setting', note: `Needs the setting ${setting}.` };
}

export function findFirstSkip(planned: PlannedCheck, context: ScopePlanContext): Skip | undefined {
    const { session } = context;
    const settings = session.settings;
    const selectedCheck =
        context.options.only?.includes(planned.check.id) === true
            ? { ...planned.check, level: 'basic' as const }
            : planned.check;
    return (
        findSettingsSkip(settings, planned.scope, selectedCheck, session.scopes) ??
        findConditionSkip(planned, session.repository) ??
        findSystemSkip(planned.check, planned.tool)
    );
}

export function findEmptySetting(settings: Settings, scope: Scope, check: Check): string | undefined {
    const setting = check.when?.setting;
    if (setting === undefined || !isSettingEmpty(scope.settings.valuesByKey[setting])) return undefined;
    const isSetInScope =
        ROOT_RUNS.includes(check.runs) &&
        settings.scopes.values().some(({ written }) => !isSettingEmpty(findValueAt(written, setting.split('.'))));
    return isSetInScope ? undefined : setting;
}

/**
Say that a setting changes nothing, when every check that reads it is off. A key outside `limits` whose configuration
has no check gets no note.
*/
export function formatUnreadNote(settings: Settings, scope: Scope, key: string): string | undefined {
    const readers = listReaderSkips(settings, scope, key);
    const skips = readers.flatMap(({ check, skip }) => (skip === undefined ? [] : [{ check, ...skip }]));
    if (skips.length < readers.length) return undefined;
    if (skips.length === 0) return key.startsWith('limits.') ? `No selected check reads ${key}.` : undefined;
    if (skips.every(({ cause }) => cause === 'level'))
        return `No selected check reads ${key} at level ${settings.level}.`;
    const readerNames = skips.map((skip) => `${skip.check} (${skip.note})`);
    return `Every check that reads ${key} is off: ${readerNames.join(', ')}`;
}

export function listSettingReaders(settings: Settings, scope: Scope, key: string): SettingReader[] {
    if (!key.startsWith('limits.')) return [];
    return listReaderSkips(settings, scope, key).map(({ check, skip }) => ({
        check,
        enabled: skip === undefined,
        ...(skip !== undefined && { note: skip.note }),
    }));
}
