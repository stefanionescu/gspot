import { z } from 'zod';
import semver from 'semver';
import { readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { buildProgram } from '#cli/main.ts';
import { ERROR_CODES } from '#cli/config/system.ts';
import { getRequired } from '#cli/system/tables.ts';
import { compareText } from '#cli/system/text/order.ts';
import { MARKERS } from '#cli/config/parsers/formats.ts';
import { listChecksById } from '#cli/manifests/checks.ts';
import { COMMAND_HELP } from '#cli/config/commands/help.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { unwrapFieldSchema } from '#cli/settings/lookup.ts';
import { GROUP_LABELS } from '#cli/config/commands/setup.ts';
import { parseYamlFile } from '#cli/parsers/formats/yaml.ts';
import type { Configuration } from '#cli/types/manifests.ts';
import { packageFolder } from '#cli/system/package/assets.ts';
import { buildCheckDescription } from '#cli/engine/reference.ts';
import { findMisePin, findPackagePin } from '#cli/tools/pins.ts';
import { buildSetupReference } from '#cli/repository/reference.ts';
import { SEMGREP_TOOL } from '#cli/config/configurations/general.ts';
import { formatRuleIndex } from '#cli/generation/builders/agents.ts';
import { commandJsonSchemas } from '#cli/schemas/commands/reports.ts';
import { MINIMUM_NODE_VERSION } from '#cli/system/package/runtime.ts';
import { RELEASE_AGE_VERSIONS } from '#cli/config/tools/installers.ts';
import { SETTINGS_BY_CONFIGURATION } from '#cli/settings/available.ts';
import { selectCheckCode } from '#cli/configurations/check-registry.ts';
import { semgrepRulesSchema } from '#cli/schemas/manifests/manifest.ts';
import type { RuleFile, FrozenLockfile } from '#cli/types/generation.ts';
import { buildCiReference } from '#cli/generation/builders/ci/reference.ts';
import { YARN_LOCKFILE, LOCKFILE_ROWS } from '#cli/config/parsers/projects.ts';
import { DOCS_PATHS, DOCS_ROUTES, GSPOT_INSTALL } from '#cli/config/manifests.ts';
import { listAlwaysSelected, selectConfigurations } from '#cli/manifests/select.ts';
import { buildJsonSchema, buildSettingsReference } from '#cli/settings/reference.ts';
import { RULES_HEADING, HOOK_PROGRAM_MISSING } from '#cli/config/generation/builders.ts';
import { listRuleReferences, formatDetectionConditions } from '#cli/manifests/reference.ts';
import { LEVEL_SUMMARY, ALL_LEVEL_SUMMARY, SETTING_NAME_PLACEHOLDER } from '#cli/config/settings/file.ts';
import type { JsonField, CliReference, CommandReference, ConfigurationReference } from '#cli/types/main.ts';
import { GLOBAL_OPTIONS, YARN_BERRY_NOTE, YARN_CLASSIC_NOTE, PROGRAM_EXIT_CODES } from '#cli/config/main.ts';
import { formatDetectedConfiguration } from '#cli/configurations/general/gspot/checks/detected-configurations.ts';

import {
    FROZEN_INSTALLS,
    YARN_BERRY_MAJOR,
    YARN_BERRY_VERSION,
    YARN_BERRY_INSTALL,
} from '#cli/config/repository/projects.ts';
import {
    MISE_RELEASE_HOSTS,
    GITHUB_TOKEN_MESSAGE,
    RECOMMENDED_MISE_VERSION,
    CHECKSUM_MISMATCH_MESSAGE,
} from '#cli/config/tools/mise.ts';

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
        semgrepRules: configuration.configs.flatMap(({ source, tool, level = 'basic' }) => {
            if (!tool.includes(SEMGREP_TOOL) || source === undefined) return [];
            const path = join(packageFolder, configuration.folder, source);
            const { rules } = parseYamlFile(path, readFileSync(path, 'utf8'), semgrepRulesSchema);
            return rules.map((rule) => ({ ...rule, level }));
        }),
        installedTools: configuration.tools.map((tool) => ({
            name: tool.name,
            version: tool.version,
            source: findPackagePin(tool)?.kind ?? (findMisePin(tool) === undefined ? 'system' : 'mise'),
        })),
    }));
}

/**
List the fields of a JSON object from its schema, each with the fields of the object or the list of objects that it
holds. A field of a union of objects appears once, with its description in the first object that holds it. A field is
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

/**
List clone commands by lockfile name so the CI guide starts with Bun. A yarn.lock gets one command for Yarn Berry
and one for Yarn Classic.
*/
function listCloneInstalls(): Pick<CliReference, 'yarnClassicInstall' | 'cloneInstalls'> {
    const { packageManager: yarn } = getRequired(LOCKFILE_ROWS, YARN_LOCKFILE, 'lockfile');
    const isYarnBerry = semver.major(YARN_BERRY_VERSION) >= YARN_BERRY_MAJOR;
    const berryInstall = [yarn, ...(isYarnBerry ? YARN_BERRY_INSTALL : FROZEN_INSTALLS[YARN_LOCKFILE])].join(' ');
    return {
        yarnClassicInstall: [yarn, ...FROZEN_INSTALLS[YARN_LOCKFILE]].join(' '),
        cloneInstalls: [
            { lockfile: YARN_LOCKFILE, note: YARN_BERRY_NOTE, command: berryInstall },
            ...(Object.keys(FROZEN_INSTALLS) as FrozenLockfile[]).map((lockfile) => {
                const { packageManager } = getRequired(LOCKFILE_ROWS, lockfile, 'lockfile');
                return {
                    lockfile,
                    note: lockfile === YARN_LOCKFILE ? YARN_CLASSIC_NOTE : undefined,
                    command: [packageManager, ...FROZEN_INSTALLS[lockfile]].join(' '),
                };
            }),
        ].toSorted((left, right) => compareText(left.lockfile, right.lockfile)),
    };
}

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
        errorCodes: ERROR_CODES,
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
        githubTokenMessage: GITHUB_TOKEN_MESSAGE.replace('<command>', () => GSPOT_INSTALL),
        checksumMismatchMessage: CHECKSUM_MISMATCH_MESSAGE.replace('<command>', () => GSPOT_INSTALL),
        runtimeMinimums: { node: MINIMUM_NODE_VERSION },
        packageManagerMinimums: RELEASE_AGE_VERSIONS,
        recommendedMiseVersion: RECOMMENDED_MISE_VERSION,
        miseReleaseHosts: [...MISE_RELEASE_HOSTS],
        settingNamePlaceholder: SETTING_NAME_PLACEHOLDER,
        routes: DOCS_ROUTES,
        urls: DOCS_PATHS,
        levelSummaries: { basic: LEVEL_SUMMARY, all: ALL_LEVEL_SUMMARY },
        allLevelTools: [...new Set(checks.flatMap(({ tools }) => tools))]
            .filter((tool) => !minimumLevelTools.has(tool))
            .toSorted(compareText),
        ...listCloneInstalls(),
        ci: buildCiReference(setup),
        suppressions: listToolSuppressions(configurations),
    };
}

export const CLI_REFERENCE = readCliReference();

export function buildReferenceRuleIndex(files: Array<Pick<RuleFile, 'target' | 'content'>>): string {
    const rules = files.map(({ target, content }) => ({ target, content, path: posix.basename(target), scopes: [''] }));
    return [MARKERS.markdown.start, '', RULES_HEADING, '', ...formatRuleIndex(rules)].join('\n');
}

export function selectReferenceConfigurations(names: readonly string[]): ReadonlyMap<string, ConfigurationReference> {
    const configurations = selectConfigurations([...names, ...listAlwaysSelected()]);
    const selected = new Set(configurations.map(({ name }) => name));
    const entries = CLI_REFERENCE.configurations.filter(({ name }) => selected.has(name));
    return new Map(entries.map((configuration) => [configuration.name, configuration]));
}
