import { z } from 'zod';
import { buildProgram } from '#cli/main.ts';
import { compareText } from '#cli/system/text/order.ts';
import { GSPOT_INSTALL } from '#cli/config/manifests.ts';
import { listChecksById } from '#cli/manifests/checks.ts';
import { COMMAND_HELP } from '#cli/config/commands/help.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { unwrapFieldSchema } from '#cli/settings/lookup.ts';
import { GROUP_LABELS } from '#cli/config/commands/setup.ts';
import type { Configuration } from '#cli/types/manifests.ts';
import type { FrozenLockfile } from '#cli/types/generation.ts';
import { YARN_LOCKFILE } from '#cli/config/parsers/projects.ts';
import { buildCheckDescription } from '#cli/engine/reference.ts';
import { findMisePin, findPackagePin } from '#cli/tools/pins.ts';
import { selectCheckCode } from '#cli/configurations/registry.ts';
import { buildCiReference } from '#cli/generation/builders/ci.ts';
import { buildSetupReference } from '#cli/repository/reference.ts';
import { formatRerunMessage } from '#cli/tools/installers/steps.ts';
import { commandJsonSchemas } from '#cli/schemas/commands/reports.ts';
import { MINIMUM_NODE_VERSION } from '#cli/system/package/runtime.ts';
import { RELEASE_AGE_VERSIONS } from '#cli/config/tools/installers.ts';
import { SETTINGS_BY_CONFIGURATION } from '#cli/settings/available.ts';
import { HOOK_PROGRAM_MISSING } from '#cli/config/generation/builders.ts';
import { LEVEL_SUMMARY, ALL_LEVEL_SUMMARY } from '#cli/config/settings/file.ts';
import { buildJsonSchema, buildSettingsReference } from '#cli/settings/reference.ts';
import { buildFrozenInstallCommand } from '#cli/repository/projects/package-manager.ts';
import { FROZEN_INSTALLS, YARN_BERRY_VERSION } from '#cli/config/repository/projects.ts';
import { listRuleReferences, formatDetectionConditions } from '#cli/manifests/reference.ts';
import type { JsonField, CliReference, CommandReference, ConfigurationReference } from '#cli/types/main.ts';
import { GLOBAL_OPTIONS, YARN_BERRY_NOTE, YARN_CLASSIC_NOTE, PROGRAM_EXIT_CODES } from '#cli/config/main.ts';
import { GITHUB_TOKEN_MESSAGE, MISE_MINIMUM_VERSION, CHECKSUM_MISMATCH_MESSAGE } from '#cli/config/tools/mise.ts';
import { formatDetectedConfiguration } from '#cli/configurations/general/gspot/checks/detected-configurations.ts';

// The docs site imports the CLI only through this file. package.json names it in `exports` under the condition
// `gspot-source`, which only this repository sets, because the published package holds no source.
export { getRequired } from '#cli/system/maps.ts';
export { compareText } from '#cli/system/text/order.ts';
export { formatNameList } from '#cli/system/text/messages.ts';
export { MISE_RELEASE_HOSTS } from '#cli/config/tools/mise.ts';
export { DOCS_PATHS, DOCS_ROUTES } from '#cli/config/manifests.ts';
export { SETTING_NAME_PLACEHOLDER } from '#cli/config/settings/file.ts';
export type { CliReference, CommandReference } from '#cli/types/main.ts';

function buildCommandReference(command: ReturnType<typeof buildProgram>['commands'][number]): CommandReference {
    const help = COMMAND_HELP[command.name() as keyof typeof COMMAND_HELP];
    return {
        name: command.name(),
        summary: command.summary(),
        description: command.description(),
        usage: `gspot ${command.name()} ${command.usage()}`.trim(),
        arguments: command.registeredArguments.map((argument) => ({
            name: argument.name(),
            description: argument.description,
            required: argument.required,
            ...(argument.argChoices !== undefined && { choices: argument.argChoices }),
            ...(argument.defaultValue !== undefined && { default: argument.defaultValue as unknown }),
        })),
        options: command
            .createHelp()
            .visibleOptions(command)
            .map((option) => ({
                flags: option.flags,
                description: option.description,
                ...(option.argChoices !== undefined && { choices: option.argChoices }),
                ...(option.defaultValue !== undefined && { default: option.defaultValue as unknown }),
            })),
        exitCodes: help.exitCodes,
        example: help.example,
    };
}

function buildConfigurationsReference(shipped: Configuration[]): ConfigurationReference[] {
    return shipped.map((configuration) => ({
        ...configuration,
        selection: {
            ...formatDetectionConditions(configuration.detect),
            requiredBy: shipped.filter((owner) => owner.requires.includes(configuration.name)).map(({ name }) => name),
        },
        settings: SETTINGS_BY_CONFIGURATION.get(configuration.name) ?? [],
        detection: formatDetectedConfiguration(configuration),
        ruleFiles: listRuleReferences(configuration),
        installedTools: configuration.tools.map((tool) => ({
            name: tool.name,
            version: tool.version,
            source: findPackagePin(tool)?.kind ?? (findMisePin(tool) === undefined ? 'system' : 'mise'),
        })),
    }));
}

/**
List the fields of a JSON object from its schema, each with the fields of the object or the list of objects that it
holds. A field of a union of objects appears once, with the description of the first object that holds it. A field is
optional when its schema is, or when an object of the union lacks it.
*/
function listJsonFields(schema: z.ZodType): JsonField[] {
    const inner = unwrapFieldSchema(schema);
    const value = inner instanceof z.ZodArray ? unwrapFieldSchema(inner.element as z.ZodType) : inner;
    const options = value instanceof z.ZodUnion ? (value.options as z.ZodType[]) : [value];
    const shapes = options.flatMap((option) => (option instanceof z.ZodObject ? [option.shape] : []));
    const fields = shapes.flatMap((shape) => Object.entries<z.ZodType>(shape));
    return fields
        .filter(([name], index) => fields.findIndex(([other]) => other === name) === index)
        .map(([name, field]) => ({
            name,
            description: field.description ?? unwrapFieldSchema(field).description,
            optional: shapes.some((shape) => !Object.hasOwn(shape, name) || shape[name] instanceof z.ZodOptional),
            fields: listJsonFields(field),
        }));
}

function listToolSuppressions(configurations: ConfigurationReference[]): CliReference['suppressions'] {
    return new Map(
        configurations.flatMap(({ tools }) =>
            tools.flatMap((tool) =>
                tool.suppression === undefined
                    ? []
                    : [[tool.name, { name: tool.name, form: tool.suppression }] as const],
            ),
        ),
    )
        .values()
        .toArray();
}

const YARN_BERRY_INSTALL_COMMAND = buildFrozenInstallCommand(YARN_LOCKFILE, YARN_BERRY_VERSION).join(' ');

/**
Read the public facts that the documentation shows. This opens no repository and starts no tool.
*/
function readCliReference(): CliReference {
    const shipped = readConfigurations()
        .values()
        .toArray()
        .toSorted((left, right) => compareText(left.name, right.name));
    const configurations = buildConfigurationsReference(shipped);
    const checks = listChecksById(configurations)
        .values()
        .map(({ check, configuration }) => {
            const explanations = selectCheckCode(check)?.explanations;
            return {
                check,
                configuration,
                ...buildCheckDescription(check, configurations, explanations),
                explanations,
            };
        })
        .toArray();
    const setup = buildSetupReference();
    const minimumLevelTools = new Set(
        checks.filter(({ check }) => check.level === 'basic').flatMap(({ tools }) => tools),
    );
    return {
        groups: GROUP_LABELS,
        commands: buildProgram(async () => {}).commands.map((command) => buildCommandReference(command)),
        globalOptions: GLOBAL_OPTIONS,
        exitCodes: PROGRAM_EXIT_CODES,
        configurations,
        checks,
        settings: buildSettingsReference(configurations),
        schema: buildJsonSchema(),
        jsonFields: Object.fromEntries(
            Object.entries(commandJsonSchemas).map(([command, schema]) => [command, listJsonFields(schema)]),
        ),
        setup,
        hookProgramMissing: HOOK_PROGRAM_MISSING,
        githubTokenMessage: formatRerunMessage(GITHUB_TOKEN_MESSAGE, GSPOT_INSTALL),
        checksumMismatchMessage: formatRerunMessage(CHECKSUM_MISMATCH_MESSAGE, GSPOT_INSTALL),
        runtimeMinimums: { node: MINIMUM_NODE_VERSION },
        packageManagerMinimums: RELEASE_AGE_VERSIONS,
        installerMinimums: { mise: MISE_MINIMUM_VERSION },
        levelSummaries: { basic: LEVEL_SUMMARY, all: ALL_LEVEL_SUMMARY },
        allLevelTools: [...new Set(checks.flatMap(({ tools }) => tools))]
            .filter((tool) => !minimumLevelTools.has(tool))
            .toSorted(compareText),
        yarnClassicInstall: buildFrozenInstallCommand(YARN_LOCKFILE, undefined).join(' '),
        cloneInstalls: [
            { lockfile: YARN_LOCKFILE, note: YARN_BERRY_NOTE, command: YARN_BERRY_INSTALL_COMMAND },
            ...(Object.keys(FROZEN_INSTALLS) as FrozenLockfile[]).map((lockfile) => ({
                lockfile,
                note: lockfile === YARN_LOCKFILE ? YARN_CLASSIC_NOTE : undefined,
                command: buildFrozenInstallCommand(lockfile, undefined).join(' '),
            })),
        ],
        ci: buildCiReference(setup),
        suppressions: listToolSuppressions(configurations),
    };
}

export const CLI_REFERENCE = readCliReference();
