import { runTool } from '#cli/tools/run.ts';
import { GspotError } from '#cli/system/errors.ts';
import type { ToolInstall } from '#cli/types/tools.ts';
import { writeProgress } from '#cli/system/terminal.ts';
import type { SpawnResult } from '#cli/types/system.ts';
import { formatExit } from '#cli/system/processes/run.ts';
import { formatSeconds } from '#cli/system/text/messages.ts';
import { NETWORK_ADVICE } from '#cli/config/tools/installers.ts';
import { RAISE_TIMEOUT_MESSAGE } from '#cli/config/tools/programs.ts';
import { redactInstallOutput } from '#cli/tools/installers/credentials.ts';

/**
Name the command that repeats the install in a message. Scan installs without a gspot.toml, and gspot install fails
there.
*/
export function formatRerunMessage(message: string, rerun: string): string {
    return message.replace('<command>', () => rerun);
}

/**
Run one command of the install, and add the command to `install.steps`, which the JSON output reports as the commands
that the install ran. A `step` label prints as progress, and names the step in the message of a time-out.
*/
export async function runInstallStep(
    install: ToolInstall,
    command: readonly string[],
    options: { cwd: string; env?: Record<string, string | undefined>; step?: string },
): Promise<SpawnResult> {
    const { step = `the command ${command.join(' ')}`, ...spawn } = options;
    install.steps.push(command);
    if (options.step !== undefined) writeProgress(`${step}\n`);
    const timeoutSeconds = install.session.settings.tool_timeout_seconds;
    const started = performance.now();
    const result = await runTool(command, { ...spawn, cancelSignal: install.session.cancelSignal, timeoutSeconds });
    install.session.cancelSignal?.throwIfAborted();
    if (result.end === 'timed-out') {
        throw new GspotError(
            'install',
            `Install stopped ${step} after ${formatSeconds(performance.now() - started)}, past tool_timeout_seconds (${String(timeoutSeconds)}s). ${RAISE_TIMEOUT_MESSAGE}`,
        );
    }
    return result;
}

export async function runRequiredInstallStep(
    install: ToolInstall,
    command: readonly string[],
    options: {
        cwd: string;
        env?: Record<string, string | undefined>;
        step: string;
        name: string;
        selectAdvice?: (result: SpawnResult) => string;
    },
): Promise<SpawnResult> {
    const { name, selectAdvice = () => NETWORK_ADVICE, ...spawn } = options;
    const result = await runInstallStep(install, command, spawn);
    if (result.code !== 0)
        throw new GspotError(
            'install',
            `${name} failed (${formatExit(result)}):\n${redactInstallOutput(result, [])}\n${selectAdvice(result)}`,
        );
    return result;
}
