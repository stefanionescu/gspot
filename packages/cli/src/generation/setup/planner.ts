import { realpathSync } from 'node:fs';
import type { RunCache } from '#cli/types/system.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { parseSettings } from '#cli/settings/parse.ts';
import { listToolNames } from '#cli/manifests/tools.ts';
import { compareText } from '#cli/system/text/order.ts';
import type { TomlTable } from '#cli/types/settings.ts';
import { readRepository } from '#cli/repository/read.ts';
import type { SessionOptions } from '#cli/types/engine.ts';
import type { Repository } from '#cli/types/repository.ts';
import { MISE_CONFIG_FILE } from '#cli/config/manifests.ts';
import { OWNER_WRITABLE_FILE } from '#cli/config/system.ts';
import { includeParentFolders } from '#cli/system/paths.ts';
import { PACKAGE_JSON } from '#cli/config/parsers/projects.ts';
import { SETTINGS_FILE } from '#cli/config/repository/files.ts';
import { listReplacedTools } from '#cli/tools/replaced-tools.ts';
import { buildGeneratedFiles } from '#cli/generation/generate.ts';
import { planInitFiles } from '#cli/generation/setup/file-plan.ts';
import { rootSettingSchemas } from '#cli/schemas/settings/file.ts';
import { readRepositorySetup } from '#cli/repository/setup/read.ts';
import { listSelectedConfigurations } from '#cli/settings/scopes.ts';
import { buildStartRunner } from '#cli/repository/projects/runner.ts';
import { openSession, listVerifiedFiles } from '#cli/engine/session.ts';
import { readCarryover } from '#cli/generation/setup/carryover/read.ts';
import { listCrlfIndexPaths } from '#cli/repository/revisions/files.ts';
import { writePlans, planReplacements } from '#cli/repository/files/writes.ts';
import { CODE_LANGUAGES } from '#cli/config/configurations/javascript/projects.ts';
import { detectPackageManager } from '#cli/repository/projects/package-manager.ts';
import { selectProposedConfigurations } from '#cli/repository/detection/proposals.ts';
import { buildInitSettings, buildSettingsDraft } from '#cli/generation/setup/settings.ts';
import { planGeneratedWrites, deleteUnusedInstallations } from '#cli/generation/write.ts';
import { readGspotPin, writeMisePin, writePackagePin } from '#cli/repository/projects/pin.ts';
import { readFormatSources, readPrettierScripts } from '#cli/generation/setup/format/prettier.ts';
import { listLintCommands, listOtherFormatScripts } from '#cli/repository/setup/lint-commands.ts';
import { readPackageJson, listInstalledDependencies } from '#cli/parsers/projects/dependencies.ts';
import { readConflictingConfigs, deleteConflictingConfigs } from '#cli/generation/setup/conflicts.ts';

import type {
    InitScan,
    InitOptions,
    InitPlanning,
    SettingsPlan,
    SettingsDraft,
    PlannedSettings,
    GeneratedFilesReport,
} from '#cli/types/generation.ts';

/**
Select where init pins gspot, and the runner that starts it from that pin. A repository that already pins gspot gets
no pin, and its session selects the runner.
*/
function selectPin(
    root: string,
    repository: Repository,
): Pick<SessionOptions, 'startRunner'> & Pick<InitPlanning, 'pinPath'> {
    if (readGspotPin(root) !== undefined) return { startRunner: undefined, pinPath: undefined };
    const manifest = readPackageJson(root, PACKAGE_JSON);
    const hasManifest =
        manifest !== undefined &&
        (Object.keys(listInstalledDependencies(manifest)).length > 0 ||
            repository.files.some(({ tags }) => CODE_LANGUAGES.some((tag) => tags.includes(tag))));
    const runner = hasManifest
        ? detectPackageManager(
              root,
              (repository.index.length === 0 ? repository.files : repository.index).map(({ path }) => path),
              [],
          ).name
        : 'mise';
    return { startRunner: buildStartRunner(runner, root), pinPath: hasManifest ? PACKAGE_JSON : MISE_CONFIG_FILE };
}

async function planSettings(plan: SettingsPlan): Promise<PlannedSettings & Pick<SettingsDraft, 'template'>> {
    const { root, draft, repository, conflictingConfigs, sessionOptions, startRunner } = plan;
    const first = parseSettings(buildInitSettings(draft, repository), root);
    const session = await openSession(root, { settings: first, ...sessionOptions });
    const carryover = await readCarryover({
        repository,
        conflictingConfigs,
        session,
        tools: listToolNames(session.toolConfigurations),
        prettierScripts: draft.prettierScripts,
        formatSources: draft.formatSources,
        trackedPaths: draft.trackedPaths,
        templateIgnore: (draft.template?.table['ignore'] ?? []) as TomlTable[],
    });
    const settingsText = buildInitSettings({ ...draft, carried: carryover.settings }, repository);
    const settings = parseSettings(settingsText, root);
    return {
        carryover,
        settingsText,
        settings,
        session: await openSession(root, { settings, ...sessionOptions, startRunner }),
        template: draft.template,
    };
}

/**
Read the repository and work out what init writes, replaces, and leaves. It changes no file. A failed verification of
the Swift grammar names `rerun`, the command of the caller that downloads it again.
*/
export async function planInit(root: string, options: InitOptions, rerun: string): Promise<InitPlanning> {
    const cache: RunCache = { root: realpathSync(root), sources: new Map(), texts: new WeakMap(), values: new Map() };
    const defaults = { tool_timeout_seconds: rootSettingSchemas.tool_timeout_seconds.parse(undefined) };
    const listing = await listVerifiedFiles(cache, { settings: defaults }, rerun);
    const repository = await readRepository(cache, listing, { generatedPaths: [], scopes: [] });
    const proposed = selectProposedConfigurations({ repository, options });
    const repositorySetup = await readRepositorySetup(cache, repository);
    const prettierScripts = await readPrettierScripts(root, repository.files, proposed.scopes);
    const formatSources = readFormatSources(root, proposed.scopes, prettierScripts, repositorySetup.conflictingConfigs);
    const trackedPaths = [...includeParentFolders(repository.files.map(({ path }) => path))];
    const { startRunner, pinPath } = selectPin(root, repository);
    const { carryover, settingsText, settings, session, template } = await planSettings({
        root,
        draft: buildSettingsDraft(proposed, options, { prettierScripts, formatSources, trackedPaths }),
        repository,
        conflictingConfigs: repositorySetup.conflictingConfigs,
        sessionOptions: { cache, listing },
        startRunner,
    });
    const tools = listToolNames(session.toolConfigurations);
    const detected = [...new Set(repositorySetup.conflictingConfigs.map(({ tool }) => tool))].toSorted(compareText);
    const generated = buildGeneratedFiles(session);
    const conflicts = readConflictingConfigs(root, repositorySetup, {
        tools,
        managedKeys: generated.managedKeys,
        formatSources,
    });
    const lintSearch = { root, files: repository.files, ...listReplacedTools(session.toolConfigurations) };
    const planning: InitScan = {
        repository: session.repository,
        repositorySetup,
        configurations: proposed,
        scopes: session.scopes,
        everySelected: listSelectedConfigurations(session.scopes),
        conflicts,
        template,
        pinPath,
        lintCommands: [...listLintCommands(lintSearch), ...listOtherFormatScripts(lintSearch)],
        carryover: carryover.rows,
        crlfPaths: await listCrlfIndexPaths(root),
    };
    const plan = planInitFiles(planning, { settings, requirements: session.toolConfigurations, generated });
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
        settingsText,
        reviewed: conflicts.reviewed,
        replaced: conflicts.deleted.map(({ path }) => path),
        pinPath,
    };
}

/**
Write gspot.toml and the generated files in one batch, which refuses before its first write, so that a refused init
writes no file and can run again. The pin edits its file after the batch, because a managed key of the generated files
can edit the same package.json, and of two plans made from the same bytes, the one written last drops the edit of the
other.
*/
export async function writeInitFiles(root: string, initPlan: InitPlanning): Promise<GeneratedFilesReport> {
    const writer = openFiles(root);
    const { session, generated, reviewed } = initPlan;
    const next = { bytes: Buffer.from(initPlan.settingsText), mode: OWNER_WRITABLE_FILE };
    const plans = planGeneratedWrites(session, generated, writer, reviewed);
    writePlans(writer, [
        ...planReplacements(writer, [{ path: SETTINGS_FILE, next }]),
        ...plans.replacements,
        ...plans.managedKeys,
        ...plans.blocks,
        ...plans.removals,
    ]);
    if (initPlan.pinPath === PACKAGE_JSON) writePackagePin(writer);
    if (initPlan.pinPath === MISE_CONFIG_FILE) writeMisePin(root);
    const applied = await deleteUnusedInstallations(session, writer, plans);
    const skippedDeletions = deleteConflictingConfigs(writer, initPlan.plan.deleted, reviewed);
    applied.notes.push(...skippedDeletions.map((path) => `kept ${path}: it changed after init read it`));
    return applied;
}
