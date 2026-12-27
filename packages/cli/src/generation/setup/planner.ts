import { GspotError } from '#cli/system/errors.ts';
import { openRunCache } from '#cli/system/cache.ts';
import { openSession } from '#cli/engine/session.ts';
import { parseSettings } from '#cli/settings/parse.ts';
import { listToolNames } from '#cli/manifests/tools.ts';
import { compareText } from '#cli/system/text/order.ts';
import type { TomlTable } from '#cli/types/settings.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import type { SessionOptions } from '#cli/types/engine.ts';
import type { Repository } from '#cli/types/repository.ts';
import { MISE_CONFIG_FILE } from '#cli/config/manifests.ts';
import { includeParentFolders } from '#cli/system/paths.ts';
import { PACKAGE_JSON } from '#cli/config/parsers/projects.ts';
import { writeGeneratedFiles } from '#cli/generation/write.ts';
import { listReplacedTools } from '#cli/tools/replaced-tools.ts';
import { buildGeneratedFiles } from '#cli/generation/generate.ts';
import { planInitFiles } from '#cli/generation/setup/file-plan.ts';
import { listProjectPaths } from '#cli/repository/files/tracked.ts';
import { readRepositorySetup } from '#cli/repository/setup/read.ts';
import { listSelectedConfigurations } from '#cli/settings/scopes.ts';
import { buildStartRunner } from '#cli/repository/projects/runner.ts';
import { readCarryover } from '#cli/generation/setup/carryover/read.ts';
import { listCrlfIndexPaths } from '#cli/repository/revisions/files.ts';
import { readRepository, listRepositoryFiles } from '#cli/repository/read.ts';
import { buildPinKeys, assertGspotPin } from '#cli/repository/projects/pin.ts';
import { CODE_LANGUAGES } from '#cli/config/configurations/javascript/projects.ts';
import { detectPackageManager } from '#cli/repository/projects/package-manager.ts';
import { buildInitSettings, buildSettingsDraft } from '#cli/generation/setup/settings.ts';
import { readFormatSources, readPrettierScripts } from '#cli/generation/setup/format/prettier.ts';
import { listLintCommands, listOtherFormatScripts } from '#cli/repository/setup/lint-commands.ts';
import { readPackageJson, listInstalledDependencies } from '#cli/parsers/projects/dependencies.ts';
import { readConflictingConfigs, deleteConflictingConfigs } from '#cli/generation/setup/conflicts.ts';
import type { InitScan, InitOptions, PlannedInit, GeneratedFilesReport } from '#cli/types/generation.ts';
import { listDetectedAdditions, selectProposedConfigurations } from '#cli/repository/detection/proposals.ts';

/**
Select where init pins gspot, and the runner that starts it from that pin. A repository that already pins gspot gets
no pin, and its session selects the runner.
*/
function selectPin(
    root: string,
    repository: Repository,
): Pick<SessionOptions, 'startRunner'> & Pick<PlannedInit, 'pinPath'> {
    const manifest = readPackageJson(root, PACKAGE_JSON);
    const hasManifest =
        manifest !== undefined &&
        (Object.keys(listInstalledDependencies(manifest)).length > 0 ||
            repository.files.some(({ tags }) => CODE_LANGUAGES.some((tag) => tags.includes(tag))));
    const runner = hasManifest ? detectPackageManager(root, listProjectPaths(repository), []).name : 'mise';
    return { startRunner: buildStartRunner(runner, root), pinPath: hasManifest ? PACKAGE_JSON : MISE_CONFIG_FILE };
}

async function planSettings(root: string, options: InitOptions, rerun: string, cancelSignal?: AbortSignal) {
    const cache = openRunCache(root);
    const listing = await listRepositoryFiles(cache);
    cancelSignal?.throwIfAborted();
    const repository = await readRepository(cache, listing);
    const version = await assertGspotPin(
        root,
        repository.index.map(({ path }) => path),
    );
    const proposed = selectProposedConfigurations({ repository, options });
    const repositorySetup = await readRepositorySetup(cache, repository);
    const prettierScripts = await readPrettierScripts(root, repository.files, proposed.scopes);
    const formatSources = readFormatSources(root, proposed.scopes, prettierScripts, repositorySetup.conflictingConfigs);
    const repositoryPaths = [...includeParentFolders(repository.files.map(({ path }) => path))];
    const { startRunner, pinPath } =
        version === undefined ? selectPin(root, repository) : { startRunner: undefined, pinPath: undefined };
    const draft = buildSettingsDraft(proposed, options, { prettierScripts, formatSources, repositoryPaths });
    const sessionOptions = { cache, listing, cancelSignal, rerun };
    const first = parseSettings(buildInitSettings(draft, repository), root);
    using session = await openSession(root, { settings: first, ...sessionOptions });
    const carryover = await readCarryover({
        repository,
        conflictingConfigs: repositorySetup.conflictingConfigs,
        session,
        tools: listToolNames(session.toolConfigurations),
        prettierScripts: draft.prettierScripts,
        formatSources: draft.formatSources,
        repositoryPaths: draft.repositoryPaths,
        templateIgnore: (draft.template?.table['ignore'] ?? []) as TomlTable[],
    });
    const settingsText = buildInitSettings({ ...draft, carried: carryover.settings }, repository);
    const settings = parseSettings(settingsText, root);
    return {
        repository,
        repositorySetup,
        proposed,
        pinPath,
        formatSources,
        template: draft.template,
        carryover,
        settingsText,
        session: await openSession(root, { settings, ...sessionOptions, startRunner }),
    };
}

function assertConfigurations(session: PlannedInit['session']): void {
    const missing = listDetectedAdditions(session).flatMap(({ scopePath, configurations, evidence }) =>
        configurations.map((name) => {
            const detail = evidence.find(({ configuration }) => configuration.name === name)?.evidence;
            const place = scopePath === '' ? '' : ` in ${scopePath}`;
            return detail === undefined ? `${name}${place}` : `${name}${place} (${detail})`;
        }),
    );
    if (missing.length > 0)
        throw new GspotError(
            'arguments',
            `--configurations leaves out ${missing.join(', ')}. Include them, leave out the flag to use detection, or use --from with reasons in removed_configurations.`,
        );
}

/**
Read the repository and work out what init writes, replaces, and leaves. It changes no file. A failed verification of
the Swift grammar names `rerun`, the command of the caller that downloads it again.
*/
export async function planInit(
    root: string,
    options: InitOptions,
    rerun: string,
    cancelSignal?: AbortSignal,
): Promise<PlannedInit> {
    const setup = await planSettings(root, options, rerun, cancelSignal);
    const { repository, repositorySetup, proposed, session, pinPath } = setup;
    if (options.configurations !== undefined) assertConfigurations(session);
    const tools = listToolNames(session.toolConfigurations);
    const detected = [...new Set(repositorySetup.conflictingConfigs.map(({ tool }) => tool))].toSorted(compareText);
    const generated = buildGeneratedFiles(session);
    const conflicts = readConflictingConfigs(root, repositorySetup, {
        tools,
        managedKeys: generated.managedKeys,
        formatSources: setup.formatSources,
    });
    const lintSearch = { root, files: repository.files, ...listReplacedTools(session.toolConfigurations) };
    const scan: InitScan = {
        repository: session.repository,
        repositorySetup,
        configurations: proposed,
        scopes: session.scopes,
        everySelected: listSelectedConfigurations(session.scopes),
        conflicts,
        template: setup.template,
        pinPath,
        lintCommands: [...listLintCommands(lintSearch), ...listOtherFormatScripts(lintSearch)],
        carryover: setup.carryover.rows,
        crlfPaths: await listCrlfIndexPaths(root),
    };
    const plan = planInitFiles(scan, {
        settings: session.settings,
        requirements: session.toolConfigurations,
        generated,
    });
    return {
        detection: {
            files: repository.files,
            detected: proposed.detected,
            scopes: proposed.scopes,
            repositorySetup,
            ownedTools: detected.filter((tool) => tools.has(tool)),
            unownedTools: detected.filter((tool) => !tools.has(tool)),
        },
        session,
        generated,
        plan,
        settingsText: setup.settingsText,
        reviewed: conflicts.reviewed,
        replaced: conflicts.deleted.map(({ path }) => path),
        pinPath,
    };
}

/**
Write gspot.toml, the generated files, and the gspot pin in one batch, which refuses before its first write, so that a
refused init writes no file and can run again.
*/
export async function writeInitFiles(root: string, planned: PlannedInit): Promise<GeneratedFilesReport> {
    const fileSystem = openFileSystem(root);
    const { session, generated, reviewed } = planned;
    const managedKeys = [...generated.managedKeys, ...buildPinKeys(root, planned.pinPath)];
    const applied = await writeGeneratedFiles(session, { ...generated, managedKeys }, fileSystem, {
        settings: { text: planned.settingsText },
        reviewed,
    });
    const skippedDeletions = deleteConflictingConfigs(fileSystem, planned.plan.deleted, reviewed);
    applied.notes.push(...skippedDeletions.map((path) => `kept ${path}: it changed after init read it`));
    return applied;
}
