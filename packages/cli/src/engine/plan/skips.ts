import type { Host } from '#cli/types/tools.ts';
import { isInFolder } from '#cli/system/paths.ts';
import { findValueAt } from '#cli/system/tables.ts';
import { listIgnores } from '#cli/settings/tables.ts';
import { LIMIT_CHECKS } from '#cli/manifests/limits.ts';
import { isRepositoryRun } from '#cli/manifests/checks.ts';
import { isScopeCovered } from '#cli/repository/scopes.ts';
import { findMissingBuild } from '#cli/tools/host-builds.ts';
import { formatNameList } from '#cli/system/text/messages.ts';
import { buildFilenameMatcher } from '#cli/system/patterns.ts';
import { isSettingEmpty } from '#cli/settings/values/written.ts';
import type { Tool, Check, Config } from '#cli/types/manifests.ts';
import type { Level, Scope, Settings } from '#cli/types/settings.ts';
import type { Repository, TrackedFile } from '#cli/types/repository.ts';
import { LOCAL_RULES_SETTING, LOCAL_RULE_EXTENSION } from '#cli/config/engine.ts';
import { listProjectDependencyNames } from '#cli/repository/projects/dependencies.ts';
import type { Skip, PlannedCheck, SettingReader, ScopePlanContext } from '#cli/types/engine.ts';

function findDependencySkip(
    dependencies: string[] | undefined,
    scopePath: string,
    dependencyFiles: Repository['dependencyFiles'],
): Skip | undefined {
    if (dependencies === undefined) return undefined;
    const dependencyNames = listProjectDependencyNames(dependencyFiles, scopePath);
    return dependencies.some((name) => dependencyNames.includes(name))
        ? undefined
        : { cause: 'condition', note: `Needs a project dependency: ${dependencies.join(', ')}.` };
}

/**
Find the skip of a check that needs a source file of its scope that a test accepts, such as a file name or a tag.
*/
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
                  `Needs a file named ${formatNameList(filenames, 'disjunction')} in this scope.`,
              )) ??
        (tags === undefined
            ? undefined
            : findSourceFileSkip(
                  search,
                  (file) => file.tags.some((tag) => tags.includes(tag)),
                  `Needs files marked ${formatNameList(tags, 'disjunction')} in this scope.`,
              ))
    );
}

function findIgnoreSkip(scope: Scope, check: Check): Skip | undefined {
    const ignored = listIgnores(scope.settings, check).find(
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

function findConfigurationSkip(scope: Scope, check: Check): Skip | undefined {
    const configuration = check.when?.configuration;
    if (configuration === undefined || scope.settings.configurations.includes(configuration)) return undefined;
    return { cause: 'condition', note: `Needs the ${configuration} configuration, which this scope does not select.` };
}

/**
Find what turns off a check that reads a setting, leaving out the skip that the setting itself causes through the `when`
record of the check: a `setting` that names it, or a `config_file` that waits for local rules when it is
`security.semgrep_rules`.
*/
function findReaderSkip(settings: Settings, scope: Scope, check: Check, key: string): Skip | undefined {
    const { setting, config_file: configFile, ...conditions } = { ...check.when };
    return findSettingsSkip(settings, scope, {
        ...check,
        when: {
            ...conditions,
            ...(setting !== undefined && setting !== key && { setting }),
            ...(configFile !== undefined && key !== LOCAL_RULES_SETTING && { config_file: configFile }),
        },
    });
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
    if (!key.startsWith('limits.')) {
        const owner = scope.configurations.find((configuration) => key.startsWith(`${configuration.name}.`));
        return (owner?.checks ?? []).map((check) => ({
            check: check.id,
            skip: findReaderSkip(settings, scope, check, key),
        }));
    }
    const names = key.slice('limits.'.length).split('.');
    const limit = names.at(-1) as string;
    const language = names.length === 1 ? undefined : names[0];
    const checks = scope.configurations.flatMap((configuration) => configuration.checks);
    return LIMIT_CHECKS.filter(
        (reader) => reader.limits.includes(limit) && (language === undefined || reader.languages.includes(language)),
    ).flatMap((reader) => {
        const check = checks.find((check) => check.id === reader.check);
        if (check === undefined) return [];
        const skip: Skip | undefined =
            settings.level === 'all'
                ? findReaderSkip(settings, scope, check, key)
                : { cause: 'level', note: `Level ${settings.level} turns it off.` };
        return [{ check: check.id, skip }];
    });
}

/**
List the rule files that the selected configurations of a scope ship for a tool at a level.
*/
export function listLocalRuleConfigs(scope: Scope, level: Level, tool: string): Config[] {
    return scope.configurations.flatMap((configuration) =>
        configuration.configs.filter(
            (file) =>
                file.tool.includes(tool) &&
                file.path.endsWith(LOCAL_RULE_EXTENSION) &&
                (file.level !== 'all' || level === 'all'),
        ),
    );
}

export function findSystemSkip(check: Check, tool: Tool | undefined, host: Host): Skip | undefined {
    if (
        check.operating_systems !== undefined &&
        !(check.operating_systems as readonly string[]).includes(host.platform)
    )
        return {
            cause: 'system',
            note: `Runs on ${formatNameList(check.operating_systems)} only, and this machine runs ${host.platform}.`,
        };
    if (tool === undefined) return undefined;
    const missing = findMissingBuild(tool, host);
    return missing === undefined ? undefined : { cause: 'system', note: `${tool.name} has no ${missing} build.` };
}

export function findSettingsSkip(settings: Settings, scope: Scope, check: Check): Skip | undefined {
    if (settings.level !== 'all' && check.level !== 'basic')
        return { cause: 'level', note: `Level ${settings.level} turns it off.` };
    const unselected = findConfigurationSkip(scope, check);
    if (unselected !== undefined) return unselected;
    const ignored = findIgnoreSkip(scope, check);
    if (ignored !== undefined) return ignored;
    const ruleFiles = findLocalRulesSkip(settings, scope, check);
    if (ruleFiles !== undefined) return ruleFiles;
    const setting = findEmptySetting(settings, scope, check);
    return setting === undefined ? undefined : { cause: 'setting', note: `Needs the setting ${setting}.` };
}

export function findFirstSkip(check: PlannedCheck, context: ScopePlanContext): Skip | undefined {
    const { session, host } = context;
    const settings = session.settings;
    const selectedCheck =
        context.options.only?.includes(check.check.id) === true
            ? { ...check.check, level: 'basic' as const }
            : check.check;
    return (
        findSettingsSkip(settings, check.scope, selectedCheck) ??
        findConditionSkip(check, session.repository) ??
        findSystemSkip(check.check, check.tool, host)
    );
}

export function findEmptySetting(settings: Settings, scope: Scope, check: Check): string | undefined {
    const setting = check.when?.setting;
    if (setting === undefined || !isSettingEmpty(scope.settings.valuesByKey[setting])) return undefined;
    const isSetInScope =
        isRepositoryRun(check) &&
        settings.scopes.values().some(({ written }) => !isSettingEmpty(findValueAt(written, setting.split('.'))));
    return isSetInScope ? undefined : setting;
}

/**
Name a reader of a setting, with what turns it off when it is off.
*/
export function formatSettingReader({ check, note }: Pick<SettingReader, 'check' | 'note'>): string {
    return note === undefined ? check : `${check} (${note})`;
}

/**
Say that a setting changes nothing, when every check that reads it is off. The note names the level only when the level
turns each reader off, and else names what turns each one off. A key outside `limits` whose configuration has no check
gets no note.
*/
export function formatUnreadNote(settings: Settings, scope: Scope, key: string): string | undefined {
    const readers = listReaderSkips(settings, scope, key);
    const skips = readers.flatMap(({ check, skip }) => (skip === undefined ? [] : [{ check, ...skip }]));
    if (skips.length < readers.length) return undefined;
    if (skips.length === 0) return key.startsWith('limits.') ? `No selected check reads ${key}.` : undefined;
    if (skips.every(({ cause }) => cause === 'level'))
        return `No selected check reads ${key} at level ${settings.level}.`;
    return `Every check that reads ${key} is off: ${skips.map((skip) => formatSettingReader(skip)).join(', ')}`;
}

export function listSettingReaders(settings: Settings, scope: Scope, key: string): SettingReader[] {
    if (!key.startsWith('limits.')) return [];
    return listReaderSkips(settings, scope, key).map(({ check, skip }) => ({
        check,
        enabled: skip === undefined,
        ...(skip !== undefined && { note: skip.note }),
    }));
}
