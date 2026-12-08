import { CLI_REFERENCE } from '@gspothq/cli/reference';
import { INTEGRATION_PAGES } from '#docs/config/integration-pages.ts';
import { excerptMarkdown, formatSettingsFile } from '#docs/mock-text.ts';
import { readRuleFile, findRuleConfiguration } from '#docs/reference/rule-files.ts';
import type { IntegrationPage, IntegrationSlug, IntegrationFacts } from '#docs/types/pages.ts';
import { RULE_EXCERPT, RULE_FILE_FOLDER, integrationPageSchema } from '#docs/config/integrations.ts';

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

function assertFindings(page: IntegrationPage, selected: Set<string>): void {
    const findings = page.longForm?.findings ?? [];
    for (const finding of findings) {
        const reference = CLI_REFERENCE.checks.find(({ check }) => check.id === finding.check);
        if (reference === undefined || !selected.has(reference.configuration.name))
            throw new Error(`The finding in ${finding.file} names ${finding.check}, which its page does not turn on.`);
        if (reference.explanations !== undefined && !Object.hasOwn(reference.explanations, finding.rule))
            throw new Error(
                `The finding in ${finding.file} names the rule ${finding.rule}, which ${finding.check} lacks.`,
            );
    }
}

/**
Read a rule file that the stack turns on.
*/
function readStackRuleFile(file: string, selected: Set<string>): string {
    const target = `${RULE_FILE_FOLDER}${file}`;
    if (!selected.has(findRuleConfiguration(target).name))
        throw new Error(`The integration page shows ${file}, which none of its configurations ships.`);
    return readRuleFile(target);
}

/**
Build the facts of an integration page from the CLI reference: the gspot.toml of the stack, the stage of each check it
lists, and its rule file with the excerpt that a window shows. A check, setting, finding, or rule file that the stack
does not turn on fails the build.
*/
export function buildIntegrationFacts(slug: IntegrationSlug): IntegrationFacts {
    const page = integrationPageSchema.parse(INTEGRATION_PAGES[slug]);
    const selected = listSelectedConfigurations(page.settings.configurations);
    const checks = page.checks.map((id) => {
        const reference = CLI_REFERENCE.checks.find(({ check }) => check.id === id);
        if (reference === undefined || !selected.has(reference.configuration.name))
            throw new Error(`The ${slug} page lists ${id}, which its gspot.toml does not turn on.`);
        return { id, stage: reference.check.stage };
    });
    assertSettings(page);
    assertFindings(page, selected);
    const ruleText = page.longForm === undefined ? undefined : readStackRuleFile(page.longForm.ruleFile, selected);
    return {
        page,
        settingsFile: formatSettingsFile(page.settings),
        checks,
        rule: ruleText === undefined ? undefined : { text: ruleText, excerpt: excerptMarkdown(ruleText, RULE_EXCERPT) },
    };
}
