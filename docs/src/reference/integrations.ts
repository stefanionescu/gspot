import type { ListRow } from '#docs/types/mocks.ts';
import { INTEGRATION_PAGES } from '#docs/config/integration/pages.ts';
import { excerptMarkdown, formatSettingsFile } from '#docs/mock-text.ts';
import { CLI_REFERENCE, type CliReference } from '@gspothq/cli/reference';
import { INTEGRATION_TIMELINES } from '#docs/config/integration/timelines.ts';
import { readRuleFile, findRuleConfiguration } from '#docs/reference/rule-files.ts';
import type { IntegrationPage, IntegrationSlug, IntegrationFacts } from '#docs/types/pages.ts';

import {
    RULE_EXCERPT,
    FIRST_SENTENCE,
    RULE_FILE_FOLDER,
    RULE_FILE_SECTION,
    INTEGRATION_SECTIONS,
    integrationPageSchema,
} from '#docs/config/integrations.ts';

type Configuration = CliReference['configurations'][number];

/**
List the configurations that a gspot.toml turns on: the ones it names, the ones they require, and the ones every
repository gets.
*/
function listSelectedConfigurations(names: readonly string[]): Set<string> {
    const selected = new Set(
        CLI_REFERENCE.configurations.filter(({ always_selected: always }) => always).map(({ name }) => name),
    );
    const pending = [...names];
    for (let name = pending.pop(); name !== undefined; name = pending.pop()) {
        if (selected.has(name)) continue;
        selected.add(name);
        pending.push(
            ...(CLI_REFERENCE.configurations.find((configuration) => configuration.name === name)?.requires ?? []),
        );
    }
    return selected;
}

function assertSettings(page: IntegrationPage): void {
    const keys = new Set<string>();
    const pending = [...CLI_REFERENCE.settings];
    for (let setting = pending.pop(); setting !== undefined; setting = pending.pop()) {
        keys.add(setting.key);
        pending.push(...setting.children);
    }
    const unknown = Object.entries(page.settings.tables)
        .flatMap(([table, values]) => Object.keys(values).map((key) => `${table}.${key}`))
        .find((key) => !keys.has(key));
    if (unknown !== undefined)
        throw new Error(`The gspot.toml of an integration page sets ${unknown}, which is no setting.`);
}

/**
Read the stage of the timeline: the stage of the checks of its findings, which all stop the same hook. Each finding
names a check that the page turns on, and a rule that the check explains.
*/
function readTimelineStage(page: IntegrationPage, selected: Set<string>): IntegrationFacts['timeline'] {
    const stages = new Set(
        page.timeline.findings.map((finding) => {
            const reference = CLI_REFERENCE.checks.find(({ check }) => check.id === finding.check);
            if (reference === undefined || !selected.has(reference.configuration.name))
                throw new Error(
                    `The finding in ${finding.file} names ${finding.check}, which its page does not turn on.`,
                );
            if (reference.explanations !== undefined && !Object.hasOwn(reference.explanations, finding.rule))
                throw new Error(
                    `The finding in ${finding.file} names the rule ${finding.rule}, which ${finding.check} lacks.`,
                );
            return reference.check.stage;
        }),
    );
    const [stage] = stages;
    if (stages.size !== 1 || (stage !== 'commit' && stage !== 'push'))
        throw new Error('The findings of a timeline come from checks of more than one stage, or of no hook.');
    return { ...page.timeline, stage };
}

/**
List what the basic checks of the stack report, from the example of each: the checks that the page lists come first,
in its order. A manual check runs in no hook, so the list leaves it out.
*/
function listExamples(page: IntegrationPage, stack: ReadonlySet<string>): ListRow[] {
    const order = new Map<string, number>(page.checks.map((id, index) => [id, index]));
    const rows = CLI_REFERENCE.checks.filter(({ check, configuration }) => {
        const isRuns = check.level === 'basic' && check.stage !== 'manual';
        return isRuns && stack.has(configuration.name) && check.example !== undefined;
    });
    return rows
        .toSorted((left, right) => (order.get(left.check.id) ?? order.size) - (order.get(right.check.id) ?? order.size))
        .map(({ check }) => ({ name: check.id, text: check.example }));
}

/**
List the ESLint plugins of the stack with their pinned versions, the rules of its own that it adds at level basic, and
the rules that it turns off with their reasons. The featured rules of the page come first.
*/
function listLintRules(page: IntegrationPage, configurations: Configuration[]): IntegrationFacts['lint'] {
    const tools = configurations.flatMap(({ installedTools }) => installedTools);
    const plugins = [...new Set(configurations.flatMap(({ eslint }) => eslint.required_tools))].map((name) => {
        const tool = tools.find((found) => found.name === name);
        if (tool?.version === undefined) throw new Error(`The ESLint plugin ${name} has no pinned version.`);
        return { name, detail: tool.version };
    });
    const messages = configurations.flatMap(({ eslint }) =>
        eslint.selectors.filter(({ level }) => level === 'basic').map(({ message }) => message),
    );
    const missing = page.featuredRules.find((message) => !messages.includes(message));
    if (missing !== undefined) throw new Error(`No ESLint rule of the stack reports "${missing}".`);
    return {
        plugins,
        added: [...new Set([...page.featuredRules, ...messages])].map((text) => ({ text })),
        off: configurations.flatMap(({ eslint }) =>
            eslint.rules_off.map(({ rules, reason }) => ({ name: rules.join(', '), text: reason })),
        ),
    };
}

/**
Read the rule file that every repository of the stack gets, and the headings of its sections.
*/
function readStackRuleFile(configurations: Configuration[]): IntegrationFacts['rule'] {
    const target = configurations
        .flatMap(({ ruleFiles }) => ruleFiles)
        .find(({ conditions }) => conditions.length === 0)?.path;
    if (target === undefined) return undefined;
    const text = readRuleFile(target);
    return {
        file: target.slice(RULE_FILE_FOLDER.length),
        text,
        excerpt: excerptMarkdown(text, RULE_EXCERPT),
        headings: text
            .split('\n')
            .filter((line) => line.startsWith(RULE_FILE_SECTION))
            .map((line) => line.slice(RULE_FILE_SECTION.length)),
    };
}

/**
List what level all adds to the stack: the number of lint rules that ESLint and Ruff add, each with one of them, then
its checks of level all with their summaries.
*/
function listLevelAll(configurations: Configuration[], stack: ReadonlySet<string>): ListRow[] {
    const { rules, tools } = INTEGRATION_SECTIONS.level;
    const eslintRules = configurations.flatMap(({ eslint }) => [...eslint.all_level_rules]);
    const eslintSelectors = configurations.flatMap(({ eslint }) =>
        eslint.selectors.filter(({ level }) => level === 'all'),
    );
    const ruffRules = configurations.flatMap(({ ruff }) => ruff.all);
    const counts = [
        { name: tools.eslint, count: eslintRules.length + eslintSelectors.length, rule: eslintRules[0] },
        { name: tools.ruff, count: ruffRules.length, rule: ruffRules[0] },
    ].flatMap(({ name, count, rule }) =>
        rule === undefined
            ? []
            : [{ name, text: rules.replace('{count}', () => String(count)).replace('{rule}', () => rule) }],
    );
    const checks = CLI_REFERENCE.checks
        .filter(({ check, configuration }) => check.level === 'all' && stack.has(configuration.name))
        .map(({ check }) => ({ name: check.id, text: check.summary }));
    return [...counts, ...checks];
}

/**
Build the facts of an integration page from the CLI reference: the gspot.toml of the stack, the stage and level of each
check it lists, its timeline, and the lists of the sections after it, which describe the configurations of the stack
itself: their settings with the first sentence of each description, and their tools other than the ESLint plugins. A
check, setting, finding, rule, or stack configuration that the gspot.toml does not turn on fails the build.
*/
export function buildIntegrationFacts(slug: IntegrationSlug): IntegrationFacts {
    const page = integrationPageSchema.parse({ ...INTEGRATION_PAGES[slug], timeline: INTEGRATION_TIMELINES[slug] });
    const selected = listSelectedConfigurations(page.settings.configurations);
    const checks = page.checks.map((id) => {
        const reference = CLI_REFERENCE.checks.find(({ check }) => check.id === id);
        if (reference === undefined || !selected.has(reference.configuration.name))
            throw new Error(`The ${slug} page lists ${id}, which its gspot.toml does not turn on.`);
        return { id, stage: reference.check.stage, level: reference.check.level };
    });
    assertSettings(page);
    const stack = new Set<string>(page.stack);
    const configurations = page.stack.map((name) => {
        const configuration = CLI_REFERENCE.configurations.find((found) => found.name === name);
        if (configuration === undefined || !selected.has(name))
            throw new Error(`The ${slug} page describes ${name}, which its gspot.toml does not turn on.`);
        return configuration;
    });
    const rule = readStackRuleFile(configurations);
    if (rule !== undefined && !selected.has(findRuleConfiguration(`${RULE_FILE_FOLDER}${rule.file}`).name))
        throw new Error(`The ${slug} page shows ${rule.file}, which none of its configurations ships.`);
    const plugins = new Set(configurations.flatMap(({ eslint }) => eslint.required_tools));
    const settings = configurations.flatMap((configuration) => configuration.settings);
    const tools = configurations.flatMap(({ installedTools }) => installedTools);
    return {
        page,
        settingsFile: formatSettingsFile(page.settings),
        checks,
        timeline: readTimelineStage(page, selected),
        examples: listExamples(page, stack),
        lint: listLintRules(page, configurations),
        rule,
        settings: new Map(settings.map((setting) => [setting.name, setting]))
            .values()
            .map(({ name, description }) => ({ name, text: FIRST_SENTENCE.exec(description)?.[0] ?? description }))
            .toArray(),
        level: listLevelAll(configurations, stack),
        tools: new Map(tools.map((tool) => [tool.name, tool]))
            .values()
            .filter(({ name }) => !plugins.has(name))
            .map(({ name, version }) => ({ name, detail: version ?? INTEGRATION_SECTIONS.tools.unpinned }))
            .toArray(),
    };
}
