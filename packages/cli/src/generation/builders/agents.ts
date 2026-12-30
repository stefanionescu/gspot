import { visit } from 'unist-util-visit';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { compareText } from '#cli/system/text/order.ts';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { FIRST_READ } from '#cli/config/settings/validation.ts';
import type { RuleFile, AgentsBlockContent } from '#cli/types/generation.ts';

import {
    BLANK_LINE,
    RULE_FIT_LINE,
    RULES_HEADING,
    COMMANDS_HEADING,
    FOLDER_RULE_LINE,
    MARKDOWN_HEADING,
    RULE_OPENING_PREFIX,
    PUSH_CHECK_SENTENCE,
    SETTINGS_EDIT_LINES,
    GENERATED_FILES_LINE,
    HOOK_REPORT_SENTENCE,
    RULE_PRECEDENCE_LINE,
    STAGED_CHECK_SENTENCE,
} from '#cli/config/generation/builders.ts';

function listIndexLines(files: RuleFile[]): string[] {
    return files
        .filter((file) => !FIRST_READ.includes(file.path))
        .map((file) => {
            const scopes = file.scopes.map((path) => `\`${path}/\``).join(', ');
            const scope = file.scopes.includes('') ? '' : ` in ${scopes}`;
            const opening = file.content.split(BLANK_LINE)[1];
            if (opening === undefined) throw new Error(`The rule file ${file.path} has no opening paragraph.`);
            const sentence = opening.replaceAll('\n', ' ').replace(RULE_OPENING_PREFIX, '');
            return `- \`${file.target}\`${scope}: ${sentence}`;
        })
        .toSorted(compareText);
}

export function formatRuleIndex(files: RuleFile[]): string[] {
    const firstRead = FIRST_READ.map((path) => `\`${GSPOT_PATHS.rules}/${path}\``);
    return [
        `Read ${new Intl.ListFormat('en', { type: 'conjunction' }).format(firstRead)} first.`,
        RULE_FIT_LINE,
        ...(files.some(({ scopes }) => !scopes.includes('')) ? [FOLDER_RULE_LINE] : []),
        RULE_PRECEDENCE_LINE,
        '',
        ...listIndexLines(files),
        '',
    ];
}

export function buildAgentsBlock({ files, startCommand, hasOwnTitle, hooksEnabled }: AgentsBlockContent): string {
    const index = files.length > 0 ? formatRuleIndex(files) : [];
    const lines = [
        RULES_HEADING,
        '',
        ...index,
        COMMANDS_HEADING,
        '',
        `Run \`${startCommand}\` wherever these instructions use \`gspot\`.`,
        '',
        `${STAGED_CHECK_SENTENCE} ${hooksEnabled ? HOOK_REPORT_SENTENCE : PUSH_CHECK_SENTENCE}`,
        '',
        ...SETTINGS_EDIT_LINES,
        '',
        GENERATED_FILES_LINE,
    ];
    return (hasOwnTitle ? lines.map((line) => line.replace(MARKDOWN_HEADING, '#$1 ')) : lines).join('\n');
}

export function hasTopHeading(text: string): boolean {
    let isFound = false;
    visit(fromMarkdown(text), 'heading', (node) => {
        if (node.depth === 1) isFound = true;
    });
    return isFound;
}
