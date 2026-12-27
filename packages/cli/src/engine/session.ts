import { NPM_PROGRAM } from '#cli/config/system.ts';
import { openRunCache } from '#cli/system/cache.ts';
import { listPackagePins } from '#cli/tools/pins.ts';
import type { RunCache } from '#cli/types/system.ts';
import { parseSettings } from '#cli/settings/parse.ts';
import { GSPOT_INSTALL } from '#cli/config/manifests.ts';
import type { SessionOptions } from '#cli/types/engine.ts';
import type { Repository } from '#cli/types/repository.ts';
import { isRootOnlySetting } from '#cli/settings/lookup.ts';
import { buildScopeSettings } from '#cli/settings/tables.ts';
import type { Configuration } from '#cli/types/manifests.ts';
import { readSettingsText } from '#cli/settings/toml/file.ts';
import { listEnabledChecks } from '#cli/engine/plan/checks.ts';
import type { Session, SessionBase } from '#cli/types/tools.ts';
import { listProjectPaths } from '#cli/repository/files/tracked.ts';
import { buildAvailableSettings } from '#cli/settings/available.ts';
import { pinProjectTypeScript } from '#cli/tools/typescript-pin.ts';
import { markGeneratedFiles } from '#cli/repository/files/classify.ts';
import { selectStartRunner } from '#cli/repository/projects/runner.ts';
import { readRepository, listRepositoryFiles } from '#cli/repository/read.ts';
import { detectPackageManager } from '#cli/repository/projects/package-manager.ts';
import { downloadGrammar, isGrammarInstalled } from '#cli/tools/installers/grammars.ts';
import type { Level, Scope, Settings, AvailableSettings } from '#cli/types/settings.ts';
import { listHostCheckTools, selectToolConfigurations } from '#cli/engine/plan/tools.ts';
import { listSelectedConfigurations, selectConfigurationsForScope } from '#cli/settings/scopes.ts';

/**
Offer at the root the root-only settings of every selected configuration, with their defaults. A root-only key is
written at the root alone, so the root scope resolves it also when only a child scope selects the configuration that
offers it.
*/
function addRootOnlySettings(availableSettings: AvailableSettings, everySelected: Configuration[], level: Level): void {
    const offered = buildAvailableSettings(everySelected, level);
    for (const [name, setting] of offered.settings) {
        if (!isRootOnlySetting(name)) continue;
        availableSettings.settings.set(name, setting);
        const shipped = offered.defaults.get(name);
        if (shipped !== undefined) availableSettings.defaults.set(name, shipped);
    }
}

function buildScopes(settings: Settings, repository: Repository): Scope[] {
    const scopes = repository.scopeFolders.map(({ path, origin }) => ({
        path,
        origin,
        configurations: selectConfigurationsForScope(settings, path),
    }));
    const everySelected = listSelectedConfigurations(scopes);
    return scopes.map((scope) => {
        const available = buildAvailableSettings(scope.configurations, settings.level);
        if (scope.path === '') addRootOnlySettings(available, everySelected, settings.level);
        return {
            ...scope,
            availableSettings: available,
            settings: buildScopeSettings(available, settings, scope.configurations, scope.path),
        };
    });
}

function selectPackageManagers(
    base: SessionBase,
    toolConfigurations: Configuration[],
    paths: string[],
): Pick<Session, 'packageManager' | 'toolPackageManager'> {
    if (Object.keys(listPackagePins(toolConfigurations).npm).length === 0)
        return { packageManager: undefined, toolPackageManager: undefined };
    const packageManager = detectPackageManager(base.root, paths, base.repository.files);
    // gspot holds back new releases only through npm, pnpm, and Bun, so a Yarn repository installs its tools with npm.
    return { packageManager, toolPackageManager: packageManager.name === 'yarn' ? NPM_PROGRAM : packageManager.name };
}

async function readSessionRepository(
    cache: RunCache,
    settings: Settings,
    options: SessionOptions,
): Promise<Repository> {
    const { listing, untracked, unreadablePaths, offline, cancelSignal, rerun } = options;
    const listed = listing ?? (await listRepositoryFiles(cache, untracked));
    const scopes = [...settings.scopes].map(([path, scope]) => ({ path, configurations: scope.configurations }));
    return readRepository(
        cache,
        { ...listed, unreadablePaths: [...listed.unreadablePaths, ...(unreadablePaths ?? [])] },
        scopes,
        async () => {
            if (offline === true) return isGrammarInstalled('swift');
            await downloadGrammar('swift', { settings, cancelSignal }, rerun ?? GSPOT_INSTALL);
            return true;
        },
    );
}

/**
A caller that lends its resource list disposes it. Otherwise the session owns the list and releases it in reverse
order. A staged check reads files from its snapshot and looks up tools in the working tree.
*/
export async function openSession(root: string, options: SessionOptions = {}): Promise<Session> {
    const {
        workTree = root,
        cache = openRunCache(root),
        toolCache = openRunCache(workTree),
        settings = parseSettings(readSettingsText(root).text, root),
        resources,
        cancelSignal,
        startRunner,
    } = options;
    const repository = await readSessionRepository(cache, settings, options);
    const paths = listProjectPaths(repository);
    const scopes = buildScopes(settings, repository);
    markGeneratedFiles(repository.files, scopes);
    const base: SessionBase = {
        configuredChecks: listEnabledChecks(scopes, settings),
        resources: resources ?? [],
        cancelSignal,
        root,
        workTree,
        startRunner: startRunner ?? selectStartRunner(root, paths),
        settings,
        repository,
        scopes,
        cache,
        toolCache,
    };
    const toolConfigurations = pinProjectTypeScript(selectToolConfigurations(base, base.configuredChecks), base);
    return {
        ...base,
        listHostTools: () => listHostCheckTools(base),
        toolConfigurations,
        ...selectPackageManagers(base, toolConfigurations, paths),
        [Symbol.dispose]: () => {
            if (resources !== undefined) return;
            for (const resource of base.resources.splice(0).toReversed()) resource[Symbol.dispose]();
        },
    };
}
