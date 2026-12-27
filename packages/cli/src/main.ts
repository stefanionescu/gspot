import { ADD_COMMAND } from '#cli/commands/add.ts';
import { SET_COMMAND } from '#cli/commands/set.ts';
import { GspotError } from '#cli/system/errors.ts';
import { LIST_COMMAND } from '#cli/commands/list.ts';
import { UNSET_COMMAND } from '#cli/commands/unset.ts';
import { DOCTOR_COMMAND } from '#cli/commands/doctor.ts';
import { IGNORE_COMMAND } from '#cli/commands/ignore.ts';
import { REMOVE_COMMAND } from '#cli/commands/remove.ts';
import { INIT_COMMAND } from '#cli/commands/init/init.ts';
import { SCAN_COMMAND } from '#cli/commands/scan/scan.ts';
import { INSTALL_COMMAND } from '#cli/commands/install.ts';
import cliPackage from '#cli-package' with { type: 'json' };
import { CHECK_COMMAND } from '#cli/commands/check/check.ts';
import { UNIGNORE_COMMAND } from '#cli/commands/unignore.ts';
import { VERSION_FLAG } from '#cli/config/tools/programs.ts';
import { readRepositoryRoot } from '#cli/repository/read.ts';
import { assertGspotPin } from '#cli/repository/projects/pin.ts';
import { EXPLAIN_COMMAND } from '#cli/commands/explain/explain.ts';
import type { CommandHelp, InvalidValue } from '#cli/types/main.ts';
import { CODE_MARK, COMMAND_HELP } from '#cli/config/commands/help.ts';
import { JSON_FLAG, EXIT_ERROR, VERBOSE_FLAG } from '#cli/config/system.ts';
import type { OptionDefinition, ArgumentDefinition, AnyCommandDefinition } from '#cli/types/commands.ts';

import {
    Option,
    Command,
    Argument,
    type Help,
    CommanderError,
    InvalidArgumentError,
} from '@commander-js/extra-typings';
import {
    print,
    printError,
    printResult,
    printUnexpectedError,
    setOutputFromArguments,
    options as outputOptions,
} from '#cli/system/terminal.ts';
import {
    HELP_FLAG,
    HELP_WIDTH,
    USAGE_LINE,
    INVALID_VALUE,
    GLOBAL_OPTIONS,
    ALLOWED_CHOICES,
    DASH_VALUE_HELP,
    HELP_ERROR_CODE,
    COMMAND_SUGGESTION,
    PROGRAM_EXIT_CODES,
    HELP_MIN_WRAP_WIDTH,
    NAME_LIST_SEPARATOR,
    PROGRAM_HELP_FOOTER,
    UNKNOWN_COMMAND_NAME,
    COMMANDS_HELP_MESSAGE,
    COMMANDER_ERROR_PREFIX,
    UNKNOWN_OPTION_ERROR_CODE,
    UNKNOWN_COMMAND_ERROR_CODE,
} from '#cli/config/main.ts';

const COMMAND_DEFINITIONS: readonly AnyCommandDefinition[] = [
    SCAN_COMMAND,
    INIT_COMMAND,
    INSTALL_COMMAND,
    CHECK_COMMAND,
    ADD_COMMAND,
    REMOVE_COMMAND,
    SET_COMMAND,
    UNSET_COMMAND,
    IGNORE_COMMAND,
    UNIGNORE_COMMAND,
    LIST_COMMAND,
    EXPLAIN_COMMAND,
    DOCTOR_COMMAND,
];

function formatInvalidValue(message: string, command: string | undefined): string | undefined {
    const groups = INVALID_VALUE.exec(message)?.groups as InvalidValue | undefined;
    if (groups === undefined) return undefined;
    const { option, value, detail } = groups;
    const choices = ALLOWED_CHOICES.exec(detail)?.[1]?.split(', ');
    const fix =
        choices === undefined ? detail : `Use ${new Intl.ListFormat('en', { type: 'disjunction' }).format(choices)}.`;
    const subject = option ?? `gspot ${String(command)}`;
    return `The value ${value.trim() === '' ? JSON.stringify(value) : value} is not valid for ${subject}. ${fix}`;
}

function formatCommanderSentence(error: CommanderError, command: string | undefined): string {
    const invalid = formatInvalidValue(error.message, command);
    if (invalid !== undefined) return invalid;
    const text = error.message.slice(COMMANDER_ERROR_PREFIX.length).replace(COMMAND_SUGGESTION, '').trim();
    const sentence = `${text.charAt(0).toUpperCase()}${text.slice(1)}${text.endsWith('.') ? '' : '.'}`;
    if (COMMAND_DEFINITIONS.find((definition) => definition.name === command)?.dashValues !== true) return sentence;
    return error.code === UNKNOWN_OPTION_ERROR_CODE ? `${sentence} ${DASH_VALUE_HELP}` : sentence;
}

function formatArgumentError(error: CommanderError, program: Command, command: string | undefined): string {
    const { message } = error;
    if (error.code === HELP_ERROR_CODE) return formatProgramHelp(program);
    if (error.code === UNKNOWN_COMMAND_ERROR_CODE) {
        const [, name] = UNKNOWN_COMMAND_NAME.exec(message) as RegExpExecArray & { 1: string };
        const commandSuggestion = COMMAND_SUGGESTION.exec(message)?.[1];
        const commandCorrection = commandSuggestion === undefined ? '' : ` Did you mean ${commandSuggestion}?`;
        return `There is no command called ${name}.${commandCorrection} ${COMMANDS_HELP_MESSAGE}`;
    }
    const helpLine =
        command === undefined ? COMMANDS_HELP_MESSAGE : `Run gspot ${command} --help to see its arguments and options.`;
    const suggestion = COMMAND_SUGGESTION.exec(message)?.[1];
    const correction = suggestion === undefined ? '' : ` Did you mean ${suggestion}?`;
    return `${formatCommanderSentence(error, command)}${correction} ${helpLine}`;
}

function printFailure(error: unknown, program: Command, options: string[]): number {
    if (error instanceof CommanderError) {
        if (error.exitCode === 0) return 0;
        const first = options.find((option) => !option.startsWith('-'));
        const command = program.commands.find((each) => each.name() === first)?.name();
        printError({ error: 'arguments', message: formatArgumentError(error, program, command) });
        return EXIT_ERROR;
    }
    if (error instanceof GspotError) {
        printError({ error: error.code, message: error.message });
        return EXIT_ERROR;
    }
    printUnexpectedError(error);
    return EXIT_ERROR;
}

function formatArgumentTerm(argument: Argument): string {
    const name = argument.argChoices?.join('|') ?? argument.name();
    const shown = argument.variadic ? `${name}...` : name;
    return argument.required ? `<${shown}>` : `[${shown}]`;
}

function formatExitCodes(rows: CommandHelp['exitCodes'], layout: Help): string {
    const width = Math.max(...rows.map(([codes]) => codes.length));
    return rows.map(([codes, meaning]) => layout.formatItem(codes, width, meaning, layout)).join('\n');
}

function formatProgramHelp(program: Command): string {
    const layout = program.createHelp();
    const rows = program.commands.map((command) => ({
        help: COMMAND_HELP[command.name() as keyof typeof COMMAND_HELP],
        term: [command.name(), ...command.registeredArguments.map((argument) => formatArgumentTerm(argument))].join(
            ' ',
        ),
    }));
    const width = Math.max(...rows.map(({ term }) => term.length));
    const groups = Map.groupBy(rows, ({ help }) => help.group);
    const sections = [...groups].map(([group, commands]) => {
        const lines = commands.map(({ term, help }) => layout.formatItem(term, width, help.summary, layout));
        return `${group}\n${lines.join('\n')}`;
    });
    const options = Object.entries(GLOBAL_OPTIONS).map(([flags, description]) =>
        layout.formatItem(flags, width, description, layout),
    );
    return [
        USAGE_LINE,
        program.description(),
        sections.join('\n\n'),
        `Options:\n${options.join('\n')}`,
        `Exit codes:\n${formatExitCodes(PROGRAM_EXIT_CODES, layout)}`,
        PROGRAM_HELP_FOOTER,
    ].join('\n\n');
}

function buildArgument({ term, choices, defaultValue }: ArgumentDefinition, description: string | undefined): Argument {
    const argument = new Argument(term, description);
    if (choices !== undefined) argument.choices(choices);
    if (defaultValue !== undefined) argument.default(defaultValue);
    return argument;
}

function buildOption(
    { flags, choices, required, list, repeats }: OptionDefinition,
    description: string | undefined,
): Option {
    const option = new Option(flags, description);
    if (choices !== undefined) option.choices(choices);
    if (required === true) option.makeOptionMandatory();
    if (list !== undefined)
        option.argParser((value: string, previous: string[] | undefined) => {
            const names = value
                .split(NAME_LIST_SEPARATOR)
                .map((name) => name.trim())
                .filter((name) => name !== '');
            if (names.length === 0) throw new InvalidArgumentError(list);
            return [...(previous ?? []), ...names];
        });
    if (repeats === true)
        option.argParser((value: string, previous: string[] | undefined) => [...(previous ?? []), value]);
    return option;
}

function addCommandDefinition(program: Command, definition: AnyCommandDefinition, helpWidth: number): Command {
    const help: CommandHelp = COMMAND_HELP[definition.name];
    const command = program
        .command(definition.name)
        .summary(help.summary)
        .description(help.description)
        .helpGroup(help.group);
    const { arguments: definedArguments = [], options = [] } = definition;
    for (const argument of definedArguments)
        command.addArgument(buildArgument(argument, help.arguments[argument.term]));
    for (const option of options) command.addOption(buildOption(option, help.options[option.flags]));
    command.option(VERBOSE_FLAG, help.options[VERBOSE_FLAG] ?? GLOBAL_OPTIONS[VERBOSE_FLAG]);
    command.option(JSON_FLAG, help.options[JSON_FLAG] ?? GLOBAL_OPTIONS[JSON_FLAG]);
    command.helpOption(HELP_FLAG, GLOBAL_OPTIONS[HELP_FLAG]);
    command.configureHelp({
        helpWidth,
        minWidthToWrap: HELP_MIN_WRAP_WIDTH,
        styleDescriptionText: (text) => text.replaceAll(CODE_MARK, ''),
    });
    const exitCodes = formatExitCodes(help.exitCodes, command.createHelp());
    command.addHelpText('after', `\nExit codes:\n${exitCodes}\n\nExample:\n  ${help.example}\n`);
    return command;
}

function isVersionRun(program: Command, name: string): boolean {
    if (program.getOptionValue('version') !== true) return false;
    return name === '' || program.commands.some((command) => command.name() === name);
}

/**
Commander may reject an argument before it reaches a later output flag. Skip operands even when they resemble flags.
*/
function listOptionWords(program: Command, commandArguments: string[]): string[] {
    const words: string[] = [];
    const iterator = commandArguments.values();
    let command: Command['commands'][number] | undefined;
    for (const word of iterator) {
        if (word === '--') break;
        words.push(word);
        if (command === undefined && !word.startsWith('-'))
            command = program.commands.find((each) => each.name() === word);
        if (
            command?.options.some((option) => option.required && (option.long === word || option.short === word)) ===
            true
        )
            iterator.next();
    }
    return words;
}

export function buildProgram(onAction: (definition: AnyCommandDefinition, command: Command) => Promise<void>): Command {
    const program: Command = new Command('gspot')
        .description(cliPackage.description)
        .enablePositionalOptions()
        .option(VERSION_FLAG, GLOBAL_OPTIONS[VERSION_FLAG])
        .option(JSON_FLAG, GLOBAL_OPTIONS[JSON_FLAG])
        .option(VERBOSE_FLAG, GLOBAL_OPTIONS[VERBOSE_FLAG])
        .helpOption(HELP_FLAG, GLOBAL_OPTIONS[HELP_FLAG])
        .helpCommand(false)
        .exitOverride();
    program.configureOutput({ writeErr: () => {} });
    const { columns } = process.stdout;
    const helpWidth = columns > 0 ? Math.min(HELP_WIDTH, columns) : HELP_WIDTH;
    for (const definition of COMMAND_DEFINITIONS) {
        const command = addCommandDefinition(program, definition, helpWidth);
        command.action(async () => {
            await onAction(definition, command);
        });
    }
    program.configureHelp({
        helpWidth,
        minWidthToWrap: HELP_MIN_WRAP_WIDTH,
        formatHelp: () => formatProgramHelp(program),
    });
    return program;
}

export async function runProgram(commandArguments: string[], cwd: string): Promise<number> {
    let exitCode = 0;
    let annotations: readonly string[] = [];
    let endReport: (() => void) | undefined;
    const program = buildProgram(async (definition, command) => {
        const flags: Record<string, unknown> = command.optsWithGlobals();
        Object.assign(
            outputOptions,
            { isJson: flags['json'] === true, isVerbose: flags['verbose'] === true },
            { notes: [] },
        );
        const raw = { arguments: command.processedArgs, flags, cwd };
        const input = definition.parse?.(raw) ?? raw;
        const root = await readRepositoryRoot(cwd);
        if (definition.checksPin === true) await assertGspotPin(root);
        endReport = definition.report?.();
        const result = await definition.run({ ...input, root, cwd });
        printResult(result);
        ({ exitCode, annotations = [] } = result);
    });
    const options = setOutputFromArguments(listOptionWords(program, commandArguments));
    try {
        const [name = ''] = program.parseOptions(commandArguments).operands;
        if (isVersionRun(program, name)) {
            printResult({ text: cliPackage.version, json: {}, exitCode: 0 });
            return 0;
        }
        await program.parseAsync(commandArguments, { from: 'user' });
        return exitCode;
    } catch (error) {
        return printFailure(error, program, options);
    } finally {
        endReport?.();
        for (const annotation of annotations) print(annotation);
    }
}
