import { posix } from 'node:path';
import type { Session } from '#cli/types/tools.ts';
import { readTrackedText } from '#cli/system/files/reads.ts';
import { INTERPRETER_COMMANDS } from '#cli/config/parsers/code.ts';
import { parseBashScript } from '#cli/parsers/code/bash/script.ts';
import { NPM_PROGRAM, WHITESPACE_RUN } from '#cli/config/system.ts';
import { listDockerInstructions } from '#cli/parsers/formats/dockerfile.ts';
import type { ScriptSyntax, DockerInstruction } from '#cli/types/parsers.ts';
import type { CheckCode, PlannedCheck, CheckFinding } from '#cli/types/engine.ts';

import {
    NGINX_IMAGE,
    EXEC_FORM_START,
    LOCKED_INSTALLS,
    INSTRUCTION_RULES,
    NPM_INSTALL_VERBS,
    SECOND_INDEX_FLAG,
    PATCH_LEVEL_VERSION,
    INSTRUCTION_MESSAGES,
    INSTRUCTION_PATTERNS,
    INSTRUCTION_EXPLANATIONS,
} from '#cli/config/configurations/docker.ts';

/**
Tell whether a command installs without its lockfile. An argument that the parser cannot read, such as `$FLAGS`, matches
no verb and no flag.
*/
function isUnlockedInstall(command: ScriptSyntax['commands'][number]): boolean {
    const [verb = '', ...rest] = command.arguments;
    const name = posix.basename(command.name);
    if (name === NPM_PROGRAM)
        return NPM_INSTALL_VERBS.has(verb) && rest.every((word) => word?.startsWith('-') === true);
    const locked = LOCKED_INSTALLS[name];
    return (
        locked?.verbs.includes(verb) === true &&
        rest.every((word) => word === undefined || !locked.flags.includes(word))
    );
}

/**
List the rules that a RUN script breaks, through the Bash parser of bash/safety, so both checks report the same
commands. The parser reads a quoted argument such as `"install"` as the shell passes it, and a download that runs in a
shell is its curl-pipe-shell form.
*/
async function listRunMatches(session: Session, text: string): Promise<Array<keyof typeof INSTRUCTION_RULES>> {
    const { commands, forms } = await parseBashScript(text, session);
    return [
        ...commands.filter((command) => isUnlockedInstall(command)).map(() => 'lockfile' as const),
        ...commands
            .filter((command) => command.arguments.some((word) => word !== undefined && SECOND_INDEX_FLAG.test(word)))
            .map(() => 'secondIndex' as const),
        ...forms.filter(({ form }) => form === 'curl-pipe-shell').map(() => 'pipedDownload' as const),
    ];
}

function hasFloatingNginxTag(text: string): boolean {
    const image = text.split(WHITESPACE_RUN).find((word) => !word.startsWith('--')) ?? '';
    const name = image.split(':', 1)[0] ?? '';
    const tag = image.slice(name.length + 1);
    return !image.includes('@') && NGINX_IMAGE.test(name) && !PATCH_LEVEL_VERSION.test(tag);
}

function listStaticMatches({ name, text }: DockerInstruction): Array<keyof typeof INSTRUCTION_RULES> {
    const program = EXEC_FORM_START.exec(text)?.groups?.['program'] ?? '';
    if (name === 'ENTRYPOINT' && INTERPRETER_COMMANDS.has(posix.basename(program))) return ['shellEntrypoint'];
    const patterned = INSTRUCTION_PATTERNS.filter((row) => row.name === name && row.pattern.test(text)).map(
        ({ match }) => match,
    );
    return name === 'FROM' && hasFloatingNginxTag(text) ? [...patterned, 'nginxTag'] : patterned;
}

async function checkInstructions(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const instructions = planned.files.flatMap(({ path }) =>
        listDockerInstructions(readTrackedText(session.cache, path)).map((instruction) => ({ ...instruction, path })),
    );
    const findings = await Promise.all(
        instructions.map(async (instruction) => {
            const matches =
                instruction.name === 'RUN'
                    ? await listRunMatches(session, instruction.text)
                    : listStaticMatches(instruction);
            return matches.map((match) => ({
                file: instruction.path,
                line: instruction.line,
                rule: INSTRUCTION_RULES[match],
                message: INSTRUCTION_MESSAGES[match],
            }));
        }),
    );
    return findings.flat();
}

export const DOCKER_INSTRUCTIONS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'docker/instructions': { check: checkInstructions, explanations: INSTRUCTION_EXPLANATIONS },
};
