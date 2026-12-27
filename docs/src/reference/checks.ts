import { posix } from 'node:path';
import { CLI_REFERENCE } from '@gspothq/cli/reference';
import type { ReferencePage } from '#docs/types/pages.ts';
import type { Suppression, CliReference } from '#docs/types/reference.ts';

import {
    formatText,
    formatTable,
    formatSection,
    buildReferencePage,
    formatConfigurationLink,
} from '#docs/reference/markdown.ts';
import {
    HELP_HEADING,
    CHECKS_HEADING,
    CHECKS_OPENING,
    PURPOSE_HEADING,
    CHECK_RUN_LABELS,
    TURN_OFF_HEADING,
    CHECK_FIX_MESSAGE,
    CHECKS_DESCRIPTION,
    CHECK_NEEDS_LABELS,
    LINT_RULES_HEADING,
    REFUSED_FORM_LABEL,
    SUPPRESSIONS_CHECK,
    MINOR_HEADING_LEVEL,
    SUBSECTION_HEADING_LEVEL,
    SUPPRESSION_FORMS_HEADING,
    REFUSED_SUPPRESSION_MESSAGE,
} from '#docs/config/reference.ts';

function formatCheckRequirements(needs: CliReference['checks'][number]['needs']): string {
    const resources = needs.flatMap((need) => (need === 'project-code' ? [] : [CHECK_NEEDS_LABELS[need]]));
    return new Intl.ListFormat('en', { type: 'conjunction' }).format([
        ...(needs.includes('project-code') ? [CHECK_NEEDS_LABELS['project-code']] : []),
        ...(resources.length === 0
            ? []
            : [`needs ${new Intl.ListFormat('en', { type: 'conjunction' }).format(resources)}`]),
    ]);
}

function formatCheckRun(reference: CliReference['checks'][number]): string {
    const { check, programs, systems, needs } = reference;
    const [program] = programs;
    const run = [
        check.stage === 'manual'
            ? `Runs only when \`gspot check --only ${check.id}\` names it`
            : `Runs at the \`${check.stage}\` [stage](${CLI_REFERENCE.routes.stage})`,
        check.level === 'basic' ? '' : `only at the \`${check.level}\` [level](${CLI_REFERENCE.routes.levels})`,
        CHECK_RUN_LABELS[check.runs],
        program === undefined || check.id.includes(program) ? '' : `with ${program}`,
        systems === undefined ? '' : `on ${new Intl.ListFormat('en', { type: 'conjunction' }).format(systems)}`,
    ]
        .filter(Boolean)
        .join(', ');
    const requirements = formatCheckRequirements(needs);
    return requirements === '' ? `${run}.` : `${run}, and ${requirements}.`;
}

function formatSuppressionComment(suppression: Suppression | undefined): string {
    if (suppression === undefined) return '';
    return suppression.forbidden === true
        ? REFUSED_SUPPRESSION_MESSAGE
        : `\n\nTo silence one place, write a comment such as:\n\n\`\`\`text\n${suppression.example ?? ''}\n\`\`\``;
}

function formatTurnOff(reference: CliReference['checks'][number]): string {
    const { turnOff, suppression } = reference;
    const commands = [
        ...(turnOff.paths === null ? [] : [turnOff.paths]),
        ...(turnOff.rule === undefined ? [] : [turnOff.rule]),
    ];
    return `\`\`\`text\n${commands.join('\n')}\n\`\`\`${formatSuppressionComment(suppression)}`;
}

function formatRuleTable(reference: CliReference['checks'][number]): string {
    if (reference.explanations === undefined) return '';
    const rules = Object.entries(reference.explanations);
    if (rules.length === 0) return '';
    return formatTable(
        ['Rule', CHECKS_HEADING, HELP_HEADING],
        rules.map(([name, explanation]) => [`\`${name}\``, explanation.description ?? '', explanation.fix ?? '']),
    );
}

export function formatCheckSection(reference: CliReference['checks'][number]): string {
    const { check } = reference;
    const facts = [
        formatCheckRun(reference),
        check.fix === undefined ? '' : CHECK_FIX_MESSAGE,
        check.when?.setting === undefined ? '' : `It skips until you set \`${check.when.setting}\`.`,
        check.when?.configuration === undefined
            ? ''
            : `It runs only in a scope that selects the \`${check.when.configuration}\` configuration.`,
    ];
    const name = posix.basename(check.id);
    const sections: Array<[string, string]> = [
        ['Why', formatText(check.why)],
        [HELP_HEADING, formatText(check.help)],
        ['Example', formatText(check.example ?? '')],
        [LINT_RULES_HEADING, formatRuleTable(reference)],
        [TURN_OFF_HEADING, formatTurnOff(reference)],
        [
            SUPPRESSION_FORMS_HEADING,
            check.id === SUPPRESSIONS_CHECK
                ? formatTable(
                      ['Tool', 'Form'],
                      CLI_REFERENCE.suppressions.map(({ name: tool, form }) => [
                          tool,
                          form.forbidden === true ? REFUSED_FORM_LABEL : `\`${form.example ?? ''}\``,
                      ]),
                  )
                : '',
        ],
    ];
    // Each check repeats these headings, so the anchor of each starts with the name of its check.
    const sectionText = sections
        .map(([title, body]) =>
            formatSection(title, body, MINOR_HEADING_LEVEL, `${name}-${title.toLowerCase().replaceAll(' ', '-')}`),
        )
        .join('');
    return formatSection(
        `\`${name}\``,
        `${formatText(check.summary)}\n\n${facts.filter(Boolean).join(' ')}\n${sectionText}`,
        SUBSECTION_HEADING_LEVEL,
    );
}

export function buildCheckIndex(): ReferencePage {
    const { checks } = CLI_REFERENCE;
    return buildReferencePage(
        'Checks reference',
        CHECKS_DESCRIPTION,
        CHECKS_OPENING +
            Object.entries(CLI_REFERENCE.groups)
                .map(([group, title]) => {
                    const groupChecks = checks.filter(({ configuration }) => configuration.group === group);
                    return formatSection(title, formatCheckTable(groupChecks));
                })
                .join(''),
    );
}

export function formatCheckTable(checks: CliReference['checks']): string {
    const rows = checks.map(({ check, configuration }) => [
        formatConfigurationLink(configuration.name, check.id),
        `\`${check.stage}\``,
        `\`${check.level}\``,
        check.summary,
    ]);
    const table = formatTable(['Check', 'Stage', 'Level', PURPOSE_HEADING], rows);
    // The check tables of a page share their column widths, and stack each check on a phone.
    return table === '' ? '' : `<div class="checks-table">\n\n${table}\n\n</div>`;
}
