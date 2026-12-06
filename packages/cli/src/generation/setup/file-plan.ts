import { getRequired } from '#cli/system/maps.ts';
import { GSPOT_FOLDER } from '#cli/config/system.ts';
import type { Generation } from '#cli/types/tools.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import type { Settings } from '#cli/types/settings.ts';
import type { Configuration } from '#cli/types/manifests.ts';
import { SETTINGS_FILE } from '#cli/config/repository/files.ts';
import { ROOT_SCOPE_MARK } from '#cli/config/repository/setup.ts';
import { isConfigurationSelected } from '#cli/settings/scopes.ts';
import { listMisePins, listPackagePins } from '#cli/tools/pins.ts';
import { listSubmodulePaths } from '#cli/repository/files/tracked.ts';
import type { InitPlan, InitScan, InitFileRow, ConflictingConfigs } from '#cli/types/generation.ts';

import {
    CI_FILE_NOTE,
    NPM_PIN_NOUN,
    CI_FILE_NOTES,
    SETTINGS_NOTE,
    TOOL_PIN_NOUN,
    GSPOT_PIN_NOTE,
    ATTRIBUTES_ROW,
    ADDS_BLOCK_NOTE,
    PYTHON_PIN_NOUN,
    RENORMALIZE_NOTE,
    FOREIGN_HOOK_NOTE,
    GSPOT_FOLDER_NOTE,
    GENERATED_FILE_NOUN,
    LINT_FOLDER_MESSAGE,
    REPLACING_FILE_NOTE,
    PRETTIER_SCRIPT_NOTE,
    REPLACED_CONFIG_NOTE,
    INSTALL_LOCKFILE_NOTE,
    TEMPLATE_SETTINGS_NOTE,
    UNREAD_SUBMODULE_MESSAGE,
    DROPPED_LINE_SETTINGS_NOTE,
} from '#cli/config/generation/setup.ts';

function buildToolProjectRows(configurations: Configuration[]): InitPlan['change'] {
    const pins = listPackagePins(configurations);
    const mise = listMisePins(configurations).length;
    const npm = Object.keys(pins.npm).length;
    const python = pins.python.length;
    return [
        ...(mise === 0
            ? []
            : [{ path: GSPOT_PATHS.miseProject, note: `${String(mise)} ${TOOL_PIN_NOUN}${mise === 1 ? '' : 's'}` }]),
        ...(npm === 0
            ? []
            : [
                  {
                      path: GSPOT_PATHS.npmProject,
                      note: `${String(npm)} ${NPM_PIN_NOUN}${npm === 1 ? '' : 's'}; ${INSTALL_LOCKFILE_NOTE}`,
                  },
              ]),
        ...(python === 0
            ? []
            : [
                  {
                      path: GSPOT_PATHS.pythonProject,
                      note: `${String(python)} ${PYTHON_PIN_NOUN}${python === 1 ? '' : 's'}; ${INSTALL_LOCKFILE_NOTE}`,
                  },
              ]),
    ];
}

function listOutermostScopes(name: string, scopes: InitScan['scopes']): string[] {
    const selecting = scopes.filter((scope) => isConfigurationSelected([scope], name)).map((scope) => scope.path);
    return selecting
        .filter((path) => selecting.every((other) => other === path || (other !== '' && !path.startsWith(`${other}/`))))
        .map((path) => (path === '' ? ROOT_SCOPE_MARK : path));
}

function buildConfigurationRows(
    { everySelected, configurations, scopes }: InitScan,
    { level }: Settings,
): InitPlan['configurations'] {
    return everySelected.map((configuration) => {
        const checks = configuration.checks.filter((check) => level === 'all' || check.level === 'basic').length;
        return {
            configuration: configuration.name,
            origin: getRequired(configurations.origins, configuration.name, 'configuration origin'),
            scopes: listOutermostScopes(configuration.name, scopes),
            checks,
            checksOff: configuration.checks.length - checks,
        };
    });
}

function buildGeneratedRow(path: string, conflicts: ConflictingConfigs): InitFileRow {
    const replaced = conflicts.deleted.find((row) => row.path === path);
    if (replaced !== undefined)
        return {
            path,
            note: [
                REPLACING_FILE_NOTE.replace('{path}', () => path),
                ...(replaced.unreadablePrettier ? [PRETTIER_SCRIPT_NOTE] : []),
                ...(replaced.dropsLineEndings ? [DROPPED_LINE_SETTINGS_NOTE] : []),
            ].join('; '),
        };
    return {
        path,
        note: Object.hasOwn(CI_FILE_NOTES, path)
            ? CI_FILE_NOTES[path as keyof typeof CI_FILE_NOTES]
            : GENERATED_FILE_NOUN,
    };
}

function buildAttributesRow(crlfPaths: string[]): InitFileRow {
    if (crlfPaths.length === 0) return ATTRIBUTES_ROW;
    const files = `${String(crlfPaths.length)} file${crlfPaths.length === 1 ? '' : 's'}`;
    return {
        ...ATTRIBUTES_ROW,
        note: `${ATTRIBUTES_ROW.note}; ${RENORMALIZE_NOTE.replace('{files}', () => files)}`,
    };
}

function buildGeneratedRows(generated: Generation, conflicts: ConflictingConfigs, tracked: Set<string>): InitFileRow[] {
    return [...generated.files, ...generated.blocks.filter(({ path }) => !tracked.has(path))]
        .filter(
            ({ path }) => path !== GSPOT_FOLDER && !path.startsWith(`${GSPOT_FOLDER}/`) && path !== ATTRIBUTES_ROW.path,
        )
        .map(({ path }) => buildGeneratedRow(path, conflicts));
}

export function planInitFiles(
    scan: InitScan,
    { settings, requirements, generated }: { settings: Settings; requirements: Configuration[]; generated: Generation },
): InitPlan {
    const { repository, repositorySetup, conflicts, template } = scan;
    const tracked = new Set(repository.files.map((file) => file.path));
    const hasAttributes = tracked.has(ATTRIBUTES_ROW.path);
    const attributesRow = buildAttributesRow(scan.crlfPaths);
    const blockRows = generated.blocks
        .filter(({ path }) => tracked.has(path) && path !== ATTRIBUTES_ROW.path)
        .map(({ path }) => ({ path, note: ADDS_BLOCK_NOTE }));
    const settingsNote =
        template === undefined ? SETTINGS_NOTE : TEMPLATE_SETTINGS_NOTE.replace('{file}', () => template.file);
    const write: InitPlan['write'] = [
        { path: SETTINGS_FILE, note: settingsNote },
        { path: `${GSPOT_FOLDER}/`, note: GSPOT_FOLDER_NOTE },
        ...buildToolProjectRows(requirements),
        ...(hasAttributes ? [] : [attributesRow]),
        ...buildGeneratedRows(generated, conflicts, tracked),
    ];
    return {
        level: settings.level,
        ...(template !== undefined && {
            from: { file: template.file, leftOutSettings: template.leftOut },
        }),
        configurations: buildConfigurationRows(scan, settings),
        write,
        deleted: conflicts.deleted
            .filter(({ path }) => write.every((row) => row.path !== path))
            .map(({ path, tool, unreadablePrettier }) => ({
                path,
                note: [
                    REPLACED_CONFIG_NOTE.replace('{tool}', () => tool),
                    ...(unreadablePrettier ? [PRETTIER_SCRIPT_NOTE] : []),
                ].join('; '),
            })),
        keep: [
            ...conflicts.kept,
            ...listSubmodulePaths(repository.index).map((path) => ({ path, note: UNREAD_SUBMODULE_MESSAGE })),
            ...repositorySetup.ci.map((path) => ({ path, note: CI_FILE_NOTE })),
            ...repositorySetup.hooks.map(({ path }) => ({ path, note: FOREIGN_HOOK_NOTE })),
        ],
        change: [
            ...(hasAttributes ? [attributesRow] : []),
            ...(scan.pinPath === undefined ? [] : [{ path: scan.pinPath, note: GSPOT_PIN_NOTE }]),
            ...blockRows,
            ...conflicts.changed,
        ],
        lintFolders: repositorySetup.lintFolders.map((folder) => ({
            path: `${folder}/`,
            note: LINT_FOLDER_MESSAGE,
        })),
        lintCommands: scan.lintCommands,
        carryover: scan.carryover,
    };
}
