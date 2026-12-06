import { join } from 'node:path';
import { existsSync, realpathSync } from 'node:fs';
import { NPM_PROGRAM } from '#cli/config/system.ts';
import { listPackagePins } from '#cli/tools/pins.ts';
import type { RunCache } from '#cli/types/system.ts';
import { findSchemaAt } from '#cli/settings/lookup.ts';
import { parseSettings } from '#cli/settings/parse.ts';
import { GSPOT_INSTALL } from '#cli/config/manifests.ts';
import type { SessionOptions } from '#cli/types/engine.ts';
import { scopeSchema } from '#cli/schemas/settings/file.ts';
import { buildScopeSettings } from '#cli/settings/tables.ts';
import { readCacheFolder } from '#cli/system/environment.ts';
import type { Configuration } from '#cli/types/manifests.ts';
import { detectGrammar } from '#cli/parsers/code/grammars.ts';
import { readSettingsText } from '#cli/settings/toml/file.ts';
import { listEnabledChecks } from '#cli/engine/plan/checks.ts';
import { buildAvailableSettings } from '#cli/settings/available.ts';
import { downloadGrammar } from '#cli/tools/installers/grammars.ts';
import { pinProjectTypescript } from '#cli/tools/typescript-pin.ts';
import { selectToolConfigurations } from '#cli/engine/plan/tools.ts';
import { selectStartRunner } from '#cli/repository/projects/runner.ts';
import { readRepository, listRepositoryFiles } from '#cli/repository/read.ts';
import type { Session, SessionBase, DownloadSession } from '#cli/types/tools.ts';
import { detectPackageManager } from '#cli/repository/projects/package-manager.ts';
import { listConfigurationGeneratedPaths } from '#cli/repository/files/classify.ts';
import { GRAMMARS_FOLDER, GRAMMAR_FILE_EXTENSION } from '#cli/config/parsers/code.ts';
import type { Level, Scope, Settings, AvailableSettings } from '#cli/types/settings.ts';
import { listSelectedConfigurations, selectConfigurationsForScope } from '#cli/settings/scopes.ts';
import type { Repository, StartRunner, UntrackedFiles, RepositoryListing } from '#cli/types/repository.ts';

/**
Offer at the root the root-only settings of every selected configuration, with their defaults. A root-only key is
written at the root alone, so the root scope resolves it also when only a child scope selects the configuration that
offers it.
*/
function addRootOnlySettings(available: AvailableSettings, everySelected: Configuration[], level: Level): void {
    const offered = buildAvailableSettings(everySelected, level);
    for (const [name, setting] of offered.settings) {
        if (findSchemaAt(name.split('.'), scopeSchema) !== undefined) continue;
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
        ['', ...settings.scopes.keys()]
            .map((scopePath) => ({ scopePath, configurations: selectConfigurationsForScope(settings, scopePath) }))
            .map(({ scopePath, configurations }) => [scopePath, configurations]),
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

async function readSessionBase(
    root: string,
    {
        toolsRoot,
        toolCache,
        resources,
        startRunner,
        ...read
    }: Parameters<typeof readSessionRepository>[0] &
        Pick<SessionBase, 'toolsRoot' | 'toolCache'> & {
            resources: Disposable[] | undefined;
            startRunner: StartRunner | undefined;
        },
): Promise<SessionBase> {
    const repository = await readSessionRepository(read);
    const scopes = buildScopes(read.settings, repository);
    return {
        configuredChecks: listEnabledChecks(scopes, read.settings),
        resources: resources ?? [],
        cancelSignal: read.cancelSignal,
        root,
        toolsRoot,
        startRunner:
            startRunner ??
            selectStartRunner(
                root,
                (repository.index.length === 0 ? repository.files : repository.index).map(({ path }) => path),
            ),
        settings: read.settings,
        repository,
        scopes,
        cache: read.cache,
        toolCache,
    };
}

function selectPackageManagers(
    base: SessionBase,
    toolConfigurations: Configuration[],
): Pick<Session, 'packageManager' | 'toolPackageManager'> {
    if (Object.keys(listPackagePins(toolConfigurations).npm).length === 0)
        return { packageManager: undefined, toolPackageManager: undefined };
    const packageManager = detectPackageManager(
        base.root,
        (base.repository.index.length === 0 ? base.repository.files : base.repository.index).map(({ path }) => path),
        base.repository.files,
    );
    // gspot holds back new releases only through npm, pnpm, and Bun, so a Yarn repository installs its tools with npm.
    return { packageManager, toolPackageManager: packageManager.name === 'yarn' ? NPM_PROGRAM : packageManager.name };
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
    if (
        listing.files.some(({ path }) => detectGrammar({ path, tags: [] }) === 'swift') &&
        !existsSync(join(readCacheFolder(), GRAMMARS_FOLDER, `swift${GRAMMAR_FILE_EXTENSION}`))
    )
        await downloadGrammar('swift', session, GSPOT_INSTALL);
    return listing;
}

/**
List the files of the repository for install, init, and scan, which repair a damaged Swift grammar before the read of
the repository stops on it.
*/
export async function listVerifiedFiles(
    cache: RunCache,
    session: DownloadSession,
    rerun: string,
): Promise<RepositoryListing> {
    const listing = await listRepositoryFiles(cache);
    if (listing.files.some(({ path }) => detectGrammar({ path, tags: [] }) === 'swift'))
        await downloadGrammar('swift', session, rerun);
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
        cache = { root: realpathSync(root), sources: new Map(), texts: new WeakMap(), values: new Map() },
        toolCache = { root: realpathSync(toolsRoot), sources: new Map(), texts: new WeakMap(), values: new Map() },
        listing,
        untracked,
        settings = parseSettings(readSettingsText(root).text, root),
        unreadablePaths,
        resources,
        cancelSignal,
        startRunner,
    }: SessionOptions = {},
): Promise<Session> {
    const base = await readSessionBase(root, {
        settings,
        cache,
        listing,
        untracked,
        unreadablePaths,
        cancelSignal,
        toolsRoot,
        toolCache,
        resources,
        startRunner,
    });
    const toolConfigurations = pinProjectTypescript(selectToolConfigurations(base, base.configuredChecks), base);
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
