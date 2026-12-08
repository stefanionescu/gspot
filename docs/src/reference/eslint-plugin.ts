import { readFileSync } from 'node:fs';
import plugin from '#eslint-plugin/plugin.ts';
import type { ReferencePage } from '#docs/types/pages.ts';
import { TOPICS } from '#eslint-plugin/registry/topics.ts';
import { PLUGIN_PREFIX } from '#eslint-plugin/config/plugin.ts';
import { DOCS_ROUTES, compareText } from '@gspothq/cli/reference';
import pluginPackage from '#eslint-plugin-package' with { type: 'json' };
import { noMagicNumbers } from '#eslint-plugin/rules/variables/no-magic-numbers.ts';
import { formatText, formatTable, formatSection, buildReferencePage } from '#docs/reference/markdown.ts';

import {
    HELP_HEADING,
    SENTENCE_END,
    TOPIC_LABELS,
    PURPOSE_HEADING,
    NO_CONFIG_MESSAGE,
    REFERENCE_FOLDERS,
    ESLINT_FIX_MESSAGE,
    SCHEMA_TYPE_LABELS,
    TABLE_HEADING_LEVEL,
    TOPIC_DESCRIPTION_END,
    SUBSECTION_HEADING_LEVEL,
    TYPE_INFORMATION_MESSAGE,
    DEFAULT_OPTION_DESCRIPTION,
} from '#docs/config/reference.ts';

function formatPluginPresets(): string {
    const presets = Object.entries(plugin.configs).map(([name, config]) => {
        const enabled = Object.keys(config.rules);
        const excluded = Object.keys(plugin.rules)
            .map((rule) => `${PLUGIN_PREFIX}/${rule}`)
            .filter((rule) => !enabled.includes(rule));
        if (excluded.length === 0) return `The \`${name}\` config turns on every lint rule.`;
        if (name !== 'all') return `The \`${name}\` config turns on ${String(enabled.length)} rules.`;
        const names = new Intl.ListFormat('en', { type: 'conjunction' }).format(excluded.map((rule) => `\`${rule}\``));
        return `The \`${name}\` config turns on every lint rule except ${names}.`;
    });
    return presets.join(' ');
}

function formatRuleOptions({
    schema,
    defaultOptions,
}: (typeof plugin.rules)[keyof typeof plugin.rules]['meta']): string {
    const optionDefault = defaultOptions?.[0];
    const defaults =
        typeof optionDefault === 'object' && !Array.isArray(optionDefault)
            ? (optionDefault as Readonly<Record<string, unknown>>)
            : undefined;
    const schemas = [schema].flat();
    const rows = schemas
        .flatMap((option) =>
            'properties' in option && option.properties !== undefined ? Object.entries(option.properties) : [],
        )
        .map(([name, shape]) => {
            const value = defaults?.[name];
            const type = typeof shape.type === 'string' ? shape.type : 'Value';
            return [
                `\`${name}\``,
                SCHEMA_TYPE_LABELS[type] ?? type,
                value === undefined ? 'Unset' : `\`${JSON.stringify(value)}\``,
                shape.description ?? DEFAULT_OPTION_DESCRIPTION,
            ];
        });
    return (
        formatTable(['Option', 'Type', 'Default', PURPOSE_HEADING], rows) ||
        schemas
            .map((option, index) => {
                const type = typeof option.type === 'string' ? option.type : 'Value';
                const description = option.description ?? SCHEMA_TYPE_LABELS[type] ?? type;
                const value = defaultOptions?.[index];
                const end = SENTENCE_END.test(description) ? '' : '.';
                const defaultText = value === undefined ? '' : ` Default: \`${JSON.stringify(value)}\`.`;
                return `Option ${String(index + 1)}: ${formatText(description)}${end}${defaultText}`;
            })
            .join('\n\n')
    );
}

function formatRuleConfigs(name: string): string {
    const configs = Object.entries(plugin.configs)
        .filter(([, configuration]) => configuration.rules[`${PLUGIN_PREFIX}/${name}`] !== undefined)
        .map(([config]) => config);
    if (configs.length === 0) return NO_CONFIG_MESSAGE;
    const names = new Intl.ListFormat('en', { type: 'conjunction' }).format(configs.map((config) => `\`${config}\``));
    return configs.length === 1 ? `On in the ${names} config.` : `On in the ${names} configs.`;
}

function formatRuleSection(rule: (typeof plugin.rules)[keyof typeof plugin.rules]): string {
    const { name } = rule;
    const { docs } = rule.meta;
    if (docs === undefined) throw new Error(`The plugin rule ${name} has no docs.`);
    const facts =
        formatRuleConfigs(name) +
        (rule.meta.fixable === undefined ? '' : ESLINT_FIX_MESSAGE) +
        (docs.requiresTypeChecking === true ? TYPE_INFORMATION_MESSAGE : '');
    // Each rule repeats these headings, so the anchor of each starts with the name of its rule.
    const sections = (
        [
            ['Why', formatText(docs.why)],
            [HELP_HEADING, formatText(docs.fix)],
            ['Example', formatText(docs.example)],
            ['Options', formatRuleOptions(rule.meta)],
        ] as const
    ).map(([title, body]) =>
        formatSection(title, body, SUBSECTION_HEADING_LEVEL, `${name}-${title.toLowerCase().replaceAll(' ', '-')}`),
    );
    return formatSection(
        `\`${name}\``,
        `${formatText(docs.description)}\n\n${facts}\n${sections.join('')}`,
        TABLE_HEADING_LEVEL,
    );
}

function formatTopicIndex(topic: string, label: string, rules: ReadonlyArray<{ name: string }>): string {
    const path = `${DOCS_ROUTES.eslintPlugin}${topic}/`;
    const links = rules.map(({ name }) => `<li id="${name}"><a href="${path}#${name}"><code>${name}</code></a></li>`);
    return formatSection(
        `[${label}](${path})`,
        `<ul class="rule-index">\n${links.join('\n')}\n</ul>`,
        SUBSECTION_HEADING_LEVEL,
    );
}

function buildTopicPage(
    label: string,
    rules: ReadonlyArray<(typeof plugin.rules)[keyof typeof plugin.rules]>,
): ReferencePage {
    const page = buildReferencePage(
        `${label} rules`,
        `${String(rules.length)} rules of \`${pluginPackage.name}\`${TOPIC_DESCRIPTION_END}`,
        rules.map((rule) => formatRuleSection(rule)).join(''),
    );
    page.data.tableOfContents = { maxHeadingLevel: TABLE_HEADING_LEVEL };
    return page;
}

export function buildPluginPages(): Map<string, ReferencePage> {
    const topics = (Object.keys(TOPICS) as Array<keyof typeof TOPICS>).toSorted(compareText).map((topic) => ({
        topic,
        label: TOPIC_LABELS[topic],
        rules: TOPICS[topic].toSorted((left, right) => compareText(left.name, right.name)),
    }));
    const readme = readFileSync(new URL('../../../packages/eslint-plugin/README.md', import.meta.url), 'utf8');
    const magicNumbers = topics.find(({ rules }) => rules.some(({ name }) => name === noMagicNumbers.name));
    if (magicNumbers === undefined) throw new Error(`No topic holds the plugin rule ${noMagicNumbers.name}.`);
    const magicNumbersLink = `[\`${PLUGIN_PREFIX}/${noMagicNumbers.name}\`](${DOCS_ROUTES.eslintPlugin}${magicNumbers.topic}/#${noMagicNumbers.name})`;
    const requirements = `Requires Node.js \`${pluginPackage.engines.node}\` and ESLint \`${pluginPackage.peerDependencies.eslint}\`. The optional rule ${magicNumbersLink} needs \`@typescript-eslint/eslint-plugin\` \`${pluginPackage.peerDependencies['@typescript-eslint/eslint-plugin']}\`.`;
    for (const heading of ['## Install\n', '## Use\n', '## Rule reference'])
        if (!readme.includes(heading)) throw new Error(`The plugin README lost its heading ${heading.trim()}.`);
    // The first paragraph of the README leads the page, and the rest of it opens the body.
    const [lead = '', ...paragraphs] = readme
        .slice(readme.indexOf('\n'), readme.indexOf('## Rule reference'))
        .trim()
        .split('\n\n');
    const introduction = paragraphs
        .join('\n\n')
        .replace('## Install\n', () => `## Install\n\n${requirements}\n`)
        .replace('## Use\n', () => `## Use\n\n${formatPluginPresets()}\n`);
    const index = buildReferencePage(
        pluginPackage.name,
        lead,
        introduction +
            formatSection(
                'Rules',
                topics.map(({ topic, label, rules }) => formatTopicIndex(topic, label, rules)).join(''),
            ),
    );
    return new Map([
        [`${REFERENCE_FOLDERS.eslintPlugin}/index`, index],
        ...topics.map(
            ({ topic, label, rules }) =>
                [`${REFERENCE_FOLDERS.eslintPlugin}/${topic}`, buildTopicPage(label, rules)] as const,
        ),
    ]);
}
