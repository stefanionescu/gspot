import { existsSync } from 'node:fs';
import { NPM_PROGRAM } from '#cli/config/system.ts';
import { listPackagePins } from '#cli/tools/pins.ts';
import type { RunCache } from '#cli/types/system.ts';
import { createRunCache } from '#cli/system/cache.ts';
import { parseSettings } from '#cli/settings/parse.ts';
import { GSPOT_INSTALL } from '#cli/config/manifests.ts';
import type { SessionOptions } from '#cli/types/engine.ts';
import { isRootOnlySetting } from '#cli/settings/lookup.ts';
import { buildScopeSettings } from '#cli/settings/tables.ts';
import type { Configuration } from '#cli/types/manifests.ts';
import { readSettingsText } from '#cli/settings/toml/file.ts';
import { listEnabledChecks } from '#cli/engine/plan/checks.ts';
import { listTrackedPaths } from '#cli/repository/files/tracked.ts';
import { buildAvailableSettings } from '#cli/settings/available.ts';
import { downloadGrammar } from '#cli/tools/installers/grammars.ts';
import { pinProjectTypescript } from '#cli/tools/typescript-pin.ts';
import { selectToolConfigurations } from '#cli/engine/plan/tools.ts';
import { selectStartRunner } from '#cli/repository/projects/runner.ts';
import { readRepository, listRepositoryFiles } from '#cli/repository/read.ts';
import { detectGrammar, buildGrammarPath } from '#cli/parsers/code/grammars.ts';
import type { Session, SessionBase, DownloadSession } from '#cli/types/tools.ts';
import { detectPackageManager } from '#cli/repository/projects/package-manager.ts';
import { listConfigurationGeneratedPaths } from '#cli/repository/files/classify.ts';
import type { Level, Scope, Settings, AvailableSettings } from '#cli/types/settings.ts';
import type { Repository, UntrackedFiles, RepositoryListing } from '#cli/types/repository.ts';

import {
    listWrittenSelections,
    listSelectedConfigurations,
    selectConfigurationsForScope,
} from '#cli/settings/scopes.ts';

/**
Offer at the root the root-only settings of every selected configuration, with their defaults. A root-only key is
written at the root alone, so the root scope resolves it also when only a child scope selects the configuration that
offers it.
*/
function addRootOnlySettings(available: AvailableSettings, everySelected: Configuration[], level: Level): void {
    const offered = buildAvailableSettings(everySelected, level);
    for (const [name, setting] of offered.settings) {
        if (!isRootOnlySetting(name)) continue;
        available.settings.set(name, setting);
        const shipped = offered.defaults.get(name);
        if (shipped !== undefined) available.defaults.set(name, shipped);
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

async function readSessionRepository({
    settings,
    cache,
    listing,
    untracked,
    unreadablePaths = [],
    cancelSignal,
}: {
    settings: Settings;
    cache: RunCache;
    listing: RepositoryListing | undefined;
    untracked: UntrackedFiles | undefined;
    unreadablePaths: string[] | undefined;
    cancelSignal: AbortSignal | undefined;
}): Promise<Repository> {
    const listed = listing ?? (await listSessionFiles(cache, { untracked, settings, cancelSignal }));
    const selected = new Map(
        listWrittenSelections(settings).map(({ scopePath, configurations }) => [scopePath, configurations]),
    );
    return readRepository(
        cache,
        { ...listed, unreadablePaths: [...listed.unreadablePaths, ...unreadablePaths] },
        {
            generatedPaths: listConfigurationGeneratedPaths(selected),
            scopes: [...settings.scopes].map(([path, scope]) => ({
                path,
                configurations: scope.configurations,
            })),
        },
    );
}

function selectPackageManagers(
    base: SessionBase,
    toolConfigurations: Configuration[],
): Pick<Session, 'packageManager' | 'toolPackageManager'> {
    if (Object.keys(listPackagePins(toolConfigurations).npm).length === 0)
        return { packageManager: undefined, toolPackageManager: undefined };
    const packageManager = detectPackageManager(base.root, listTrackedPaths(base.repository), base.repository.files);
    // gspot holds back new releases only through npm, pnpm, and Bun, so a Yarn repository installs its tools with npm.
    return { packageManager, toolPackageManager: packageManager.name === 'yarn' ? NPM_PROGRAM : packageManager.name };
}

/**
Tell whether a listing holds a Swift file, which the read of the repository parses with the Swift grammar.
*/
function hasSwiftFile(listing: RepositoryListing): boolean {
    return listing.files.some(({ path }) => detectGrammar({ path, tags: [] }) === 'swift');
}

/**
List the files of the repository for a session. A read of the repository parses each Swift file, so a listing with a
Swift file downloads the Swift grammar when the shared folder lacks it. Install, init, and scan test the SHA-256 value
of a grammar that the folder holds through `listVerifiedFiles`, so this listing does not read it.
*/
async function listSessionFiles(
    cache: RunCache,
    { untracked, ...session }: Pick<SessionOptions, 'untracked'> & DownloadSession,
): Promise<RepositoryListing> {
    const listing = await listRepositoryFiles(cache, untracked);
    if (hasSwiftFile(listing) && !existsSync(buildGrammarPath('swift')))
        await downloadGrammar('swift', session, GSPOT_INSTALL);
    return listing;
}

/**
List the files of the repository for install, init, and scan, which repair a damaged Swift grammar before the read of
the repository stops on it. When the listing holds a Swift file, download the grammar unless the shared folder holds it
with its SHA-256 value. A failed verification names `rerun`, the command that downloads it again.
*/
export async function listVerifiedFiles(
    cache: RunCache,
    session: DownloadSession,
    rerun: string,
): Promise<RepositoryListing> {
    const listing = await listRepositoryFiles(cache);
    if (hasSwiftFile(listing)) await downloadGrammar('swift', session, rerun);
    return listing;
}

/**
Open a session on a folder. Disposing the session releases the resources that it made, last made first. A session that
another session hands its resources to leaves their release to that session.
*/
export async function openSession(
    root: string,
    {
        toolsRoot = root,
        cache = createRunCache(root),
        toolCache = createRunCache(toolsRoot),
        listing,
        untracked,
        settings = parseSettings(readSettingsText(root).text, root),
        unreadablePaths,
        resources,
        cancelSignal,
        startRunner,
    }: SessionOptions = {},
): Promise<Session> {
    const repository = await readSessionRepository({
        settings,
        cache,
        listing,
        untracked,
        unreadablePaths,
        cancelSignal,
    });
    const scopes = buildScopes(settings, repository);
    const configuredChecks = listEnabledChecks(scopes, settings);
    const base: SessionBase = {
        configuredChecks,
        resources: resources ?? [],
        cancelSignal,
        root,
        toolsRoot,
        startRunner: startRunner ?? selectStartRunner(root, listTrackedPaths(repository)),
        settings,
        repository,
        scopes,
        cache,
        toolCache,
    };
    const toolConfigurations = pinProjectTypescript(selectToolConfigurations(base, configuredChecks), base);
    return {
        ...base,
        toolConfigurations,
        ...selectPackageManagers(base, toolConfigurations),
        [Symbol.dispose]: () => {
            if (resources !== undefined) return;
            for (const resource of base.resources.splice(0).toReversed()) resource[Symbol.dispose]();
        },
    };
}
