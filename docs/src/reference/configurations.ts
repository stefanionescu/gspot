import { posix } from 'node:path';
import { CLI_REFERENCE } from '@gspothq/cli/reference';
import type { CliReference } from '#docs/types/reference.ts';
import { formatCheckSection } from '#docs/reference/checks.ts';
import { formatSettingLink } from '#docs/reference/settings.ts';
import { SITE_TITLE, TITLE_DELIMITER } from '#docs/config/site.ts';
import type { ReferencePage, ConfigurationGuide } from '#docs/types/pages.ts';
import { formatTable, formatSection, buildReferencePage, formatConfigurationLink } from '#docs/reference/markdown.ts';

import {
    SETS_HEADING,
    CHECKS_HEADING,
    ALL_FILES_LABEL,
    SETTINGS_HEADING,
    DEFAULTS_HEADING,
    SELECTED_HEADING,
    INSTALLED_HEADING,
    REFERENCE_FOLDERS,
    RULE_FILE_HEADING,
    RULES_OFF_HEADING,
    LINT_RULES_HEADING,
    RULE_FILES_HEADING,
    SELF_INSTALL_LABEL,
    CONDITION_SEPARATOR,
    LOCAL_FILES_MESSAGE,
    CONFIG_FILES_HEADING,
    IGNORED_PATHS_HEADING,
    CONFIGURATIONS_OPENING,
    TOOLS_VERSIONS_HEADING,
    ALWAYS_SELECTED_MESSAGE,
    CONFIGURATION_TITLE_LABEL,
    CONFIGURATIONS_DESCRIPTION,
} from '#docs/config/reference.ts';

function formatRuleFiles(configuration: CliReference['configurations'][number]): string {
    const rows = configuration.ruleFiles.map(({ path, conditions, exclusions }) => {
        const unless = exclusions.length === 0 ? '' : `, ${exclusions.join(', ')}`;
        return [
            `\`${path}\``,
            conditions.length === 0 ? 'Always' : `The repository has ${conditions.join(CONDITION_SEPARATOR)}${unless}.`,
        ];
    });
    return formatTable([RULE_FILE_HEADING, INSTALLED_HEADING], rows);
}

function formatLintRulesOff(configuration: CliReference['configurations'][number]): string {
    const exclusions: Array<{ rules: string[]; files?: string[] | undefined; reason: string }> = [
        ...configuration.eslint.rules_off,
        ...configuration.markdownlint.rules_off,
    ];
    const rows = exclusions.map((exclusion) => [
        exclusion.rules.map((rule) => `\`${rule}\``).join(', '),
        exclusion.files?.map((path) => `\`${path}\``).join(', ') ?? ALL_FILES_LABEL,
        exclusion.reason,
    ]);
    return formatTable([LINT_RULES_HEADING, 'Files', 'Why'], rows);
}

function formatSelection(configuration: CliReference['configurations'][number]): string {
    if (configuration.always_selected) return ALWAYS_SELECTED_MESSAGE;
    const { conditions, exclusions, requiredBy } = configuration.selection;
    const unless = exclusions.length === 0 ? '' : `, ${exclusions.join(', ')}`;
    const selected = conditions.length === 0 ? '' : `A scope has ${conditions.join(CONDITION_SEPARATOR)}${unless}.`;
    const owners = new Intl.ListFormat('en', { type: 'disjunction' }).format(
        requiredBy.map((name) => formatConfigurationLink(name)),
    );
    return (
        [selected, owners === '' ? '' : `Also when ${owners} requires it.`].filter(Boolean).join(' ') ||
        `You run \`gspot add ${configuration.name}\`.`
    );
}

function formatToolVersion(
    configuration: CliReference['configurations'][number],
    tool: CliReference['configurations'][number]['installedTools'][number],
): string {
    if (tool.version !== undefined) return `\`${tool.version}\``;
    const minimum = configuration.tools.find(({ name }) => name === tool.name)?.min_version;
    return minimum === undefined ? 'Any' : `\`${minimum}\` or later`;
}

function listWrittenFiles(configuration: CliReference['configurations'][number]): string[] {
    const pointers = configuration.configs.flatMap(({ pointer }) =>
        pointer === undefined ? [] : (pointer.folders ?? ['']).map((folder) => posix.join(folder, pointer.path)),
    );
    const targets = configuration.configs.map((config) => config.path);
    return [...new Set([...pointers, ...targets])].map((path) => `\`${path}\``);
}

function listInstalledSections(configuration: CliReference['configurations'][number]): Array<[string, string]> {
    const tools = configuration.installedTools.map((tool) => [
        tool.name,
        formatToolVersion(configuration, tool) + (tool.source === 'system' ? SELF_INSTALL_LABEL : ''),
    ]);
    const written = listWrittenFiles(configuration);
    const ignored = configuration.ignored_paths.map((path) => `\`${path}\``);
    return [
        [TOOLS_VERSIONS_HEADING, formatTable(['Tool', 'Version'], tools)],
        [CONFIG_FILES_HEADING, new Intl.ListFormat('en', { type: 'conjunction' }).format(written)],
        [
            IGNORED_PATHS_HEADING,
            ignored.length === 0
                ? ''
                : `${new Intl.ListFormat('en', { type: 'conjunction' }).format(ignored)}. ${LOCAL_FILES_MESSAGE}`,
        ],
    ];
}

function formatConfigurationGuide(name: string, guides: Map<string, ConfigurationGuide>): string {
    const guide = guides.get(name);
    if (guide === undefined) return '';
    const { slug, title } = guide;
    return `Read [${title}](/${slug}/).`;
}

function buildConfigurationPage(
    configuration: CliReference['configurations'][number],
    guides: Map<string, ConfigurationGuide>,
): ReferencePage {
    const selection = formatSelection(configuration);
    const defaults = Object.entries(configuration.defaults).map(([name, value]) => [
        `\`${name}\``,
        `\`${JSON.stringify(value)}\``,
    ]);
    const settings = configuration.settings.map((setting) => [formatSettingLink(setting.name), setting.description]);

    const sections: Array<[string, string]> = [
        [SELECTED_HEADING, selection],
        [
            'Checks',
            CLI_REFERENCE.checks
                .filter(({ configuration: owner }) => owner.name === configuration.name)
                .map((reference) => formatCheckSection(reference))
                .join(''),
        ],
        [SETTINGS_HEADING, formatTable(['Setting', SETS_HEADING], settings)],
        [
            'Semgrep rules',
            formatTable(
                ['Rule', 'From level', 'Message'],
                configuration.semgrepRules.map(({ id, level, message }) => [`\`${id}\``, level, message]),
            ),
        ],
        [
            'ESLint syntax checks',
            formatTable(
                ['From level', 'Message'],
                configuration.eslint.selectors.map(({ level, message }) => [level, message]),
            ),
        ],
        [RULES_OFF_HEADING, formatLintRulesOff(configuration)],
        [DEFAULTS_HEADING, formatTable(['Setting', 'Value'], defaults)],
        [RULE_FILES_HEADING, formatRuleFiles(configuration)],
        ...listInstalledSections(configuration),
    ];
    const required = new Intl.ListFormat('en', { type: 'conjunction' }).format(
        configuration.requires.map((name) => formatConfigurationLink(name)),
    );
    const opening = [
        required === '' ? '' : `\`${configuration.name}\` requires ${required}.`,
        formatConfigurationGuide(configuration.name, guides),
    ]
        .filter(Boolean)
        .join(' ');
    const body = opening + sections.map(([title, content]) => formatSection(title, content)).join('');
    const page = buildReferencePage(configuration.name, configuration.description, body);
    page.data.head = [
        {
            tag: 'title',
            content: `${configuration.name} ${CONFIGURATION_TITLE_LABEL} ${TITLE_DELIMITER} ${SITE_TITLE}`,
        },
    ];
    return page;
}

export function buildConfigurationPages(guides: Map<string, ConfigurationGuide>): Map<string, ReferencePage> {
    const alwaysSelected = CLI_REFERENCE.configurations
        .filter(({ always_selected }) => always_selected)
        .map(({ name }) => formatConfigurationLink(name));
    const groupSections = Object.entries(CLI_REFERENCE.groups).map(([group, title]) => {
        const rows = CLI_REFERENCE.configurations
            .filter((configuration) => configuration.group === group)
            .map((configuration) => [formatConfigurationLink(configuration.name), configuration.description]);
        // The tables of the page share their column widths.
        return formatSection(
            title,
            `<div class="field-table">\n\n${formatTable(['Configuration', CHECKS_HEADING], rows)}\n\n</div>`,
        );
    });
    const index = buildReferencePage(
        'Configurations',
        CONFIGURATIONS_DESCRIPTION,
        CONFIGURATIONS_OPENING +
            formatSection('Core checks', new Intl.ListFormat('en', { type: 'conjunction' }).format(alwaysSelected)) +
            groupSections.join(''),
    );
    const pages = new Map<string, ReferencePage>([[`${REFERENCE_FOLDERS.configurations}/index`, index]]);
    for (const configuration of CLI_REFERENCE.configurations)
        pages.set(
            `${REFERENCE_FOLDERS.configurations}/${configuration.name}`,
            buildConfigurationPage(configuration, guides),
        );
    return pages;
}
