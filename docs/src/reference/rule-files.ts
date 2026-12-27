import { posix } from 'node:path';
import { RULE_OPENING } from '#docs/config/frame.ts';
import { CLI_REFERENCE } from '@gspothq/cli/reference';
import type { CliReference } from '#docs/types/reference.ts';

/**
Find the configuration that ships the rule file that gspot writes at `target`, such as `.gspot/rules/SQL.md`.
*/
export function findRuleConfiguration(target: string): CliReference['configurations'][number] {
    const configuration = CLI_REFERENCE.configurations.find(({ ruleFiles }) =>
        ruleFiles.some(({ path }) => path === target),
    );
    if (configuration === undefined) throw new Error(`No configuration ships the rule file ${target}.`);
    return configuration;
}

/**
Read the text of the rule file that gspot writes at `target` from the rules folder of its configuration.
*/
export function readRuleFile(target: string): string {
    const source = `/${findRuleConfiguration(target).folder}/rules/${posix.basename(target)}`;
    const files = import.meta.glob<string>('../../../packages/cli/src/configurations/*/*/rules/*.md', {
        query: '?raw',
        import: 'default',
        eager: true,
    });
    const text = Object.entries(files).find(([path]) => path.endsWith(source))?.[1];
    if (text === undefined) throw new Error(`The rule file ${source} is missing.`);
    return text.replaceAll('\r\n', '\n');
}

/**
Build the list of rule files that AGENTS.md holds, in name order: each line names a file and the sentence that opens it.
*/
export function buildRuleIndex(targets: readonly string[]): string[] {
    return targets
        .map((target) => {
            const [, opening] = readRuleFile(target).split('\n\n', 2);
            if (opening === undefined) throw new Error(`The rule file ${target} has no opening paragraph.`);
            return `- \`${target}\`: ${opening.replaceAll('\n', ' ').replace(RULE_OPENING, '')}`;
        })
        .toSorted();
}
