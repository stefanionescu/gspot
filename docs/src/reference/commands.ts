import { CLI_REFERENCE } from '@gspothq/cli/reference';
import type { ReferencePage } from '#docs/types/pages.ts';
import type { CommandReference } from '#docs/types/reference.ts';
import { formatText, formatTable, formatSection, buildReferencePage } from '#docs/reference/markdown.ts';

import {
    EXAMPLE_MESSAGE,
    PURPOSE_HEADING,
    COMMANDS_OPENING,
    EXIT_CODE_HEADING,
    DEFINITION_HEADING,
    EXIT_CODES_HEADING,
    COMMANDS_DESCRIPTION,
    ENVIRONMENT_VARIABLES,
    GLOBAL_OPTIONS_HEADING,
    ENVIRONMENT_VARIABLES_HEADING,
} from '#docs/config/reference.ts';

function formatChoices(value: Pick<CommandReference['arguments'][number], 'choices' | 'default'>): string {
    const listed = value.choices?.map((choice) => `\`${choice}\``).join(', ');
    const choices = listed === undefined ? '' : ` Choices: ${listed}.`;
    const shown = typeof value.default === 'string' ? value.default : JSON.stringify(value.default);
    const defaultValue = value.default === undefined ? '' : ` Default: \`${shown}\`.`;
    return choices + defaultValue;
}

function formatCommand(command: CommandReference): string {
    const argumentRows = command.arguments.map((argument) => [
        `\`${argument.name}\``,
        `${argument.description}.${formatChoices(argument)}`,
    ]);
    const globalOptions: Readonly<Record<string, string>> = CLI_REFERENCE.globalOptions;
    const optionRows = command.options
        .filter((option) => globalOptions[option.flags] !== option.description)
        .map((option) => [`\`${option.flags}\``, `${option.description}.${formatChoices(option)}`]);
    const blocks = [
        formatText(command.description),
        `\`\`\`shell\n${command.usage}\n\`\`\``,
        ...(command.example === `gspot ${command.name}`
            ? []
            : [EXAMPLE_MESSAGE, `\`\`\`shell\n${command.example}\n\`\`\``]),
        formatTable(['Argument', DEFINITION_HEADING], argumentRows),
        formatTable(['Option', PURPOSE_HEADING], optionRows),
        formatTable(
            [EXIT_CODE_HEADING, 'Meaning'],
            command.exitCodes.map(([codes, meaning]) => [`\`${codes}\``, meaning]),
        ),
    ];
    return formatSection(`gspot ${command.name}`, blocks.filter(Boolean).join('\n\n'));
}

export function buildCommandPage(): ReferencePage {
    const { commands } = CLI_REFERENCE;
    const commandRows = commands.map((command) => [
        `[\`gspot ${command.name}\`](#gspot-${command.name})`,
        command.summary,
    ]);
    const globalOptions = Object.entries(CLI_REFERENCE.globalOptions).map(([flags, description]) => [
        `\`${flags}\``,
        `${description}.`,
    ]);
    const exitCodes = CLI_REFERENCE.exitCodes.map(([codes, meaning]) => [`\`${codes}\``, meaning]);
    return buildReferencePage(
        'Commands',
        COMMANDS_DESCRIPTION,
        `${COMMANDS_OPENING + formatTable(['Command', PURPOSE_HEADING], commandRows)}\n${commands
            .map((command) => formatCommand(command))
            .join('')}${formatSection(
            GLOBAL_OPTIONS_HEADING,
            formatTable(['Option', PURPOSE_HEADING], globalOptions),
        )}${formatSection(EXIT_CODES_HEADING, formatTable([EXIT_CODE_HEADING, 'Meaning'], exitCodes))}${formatSection(
            ENVIRONMENT_VARIABLES_HEADING,
            formatTable(['Variable', PURPOSE_HEADING], ENVIRONMENT_VARIABLES),
        )}`,
    );
}
