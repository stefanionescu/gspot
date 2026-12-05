import { CheckStop } from '#cli/system/errors.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import type { Finding } from '#cli/types/engine/run.ts';
import type { SpawnResult } from '#cli/types/system.ts';
import { convertToPosixPath } from '#cli/system/paths.ts';
import type { Tool, Check } from '#cli/types/manifests.ts';
import type { OutputCheck } from '#cli/types/engine/tool-runs.ts';
import { formatExit, formatOutputTail } from '#cli/system/processes/run.ts';

import {
    OUT_OF_MEMORY,
    MODULE_FAILURE,
    BROKEN_TOOL_ADVICE,
    OUT_OF_MEMORY_MESSAGE,
    NO_ERROR_OUTPUT_MESSAGE,
    MISSING_GENERATED_FILE_MESSAGE,
} from '#cli/config/engine.ts';

/**
End a crash message with the install command when a module under the tool folder failed to load, because install
replaces a damaged or partial tool there.
*/
function addInstallAdvice(text: string, result: Pick<SpawnResult, 'stdout' | 'stderr'>): string {
    const output = `${result.stderr}\n${result.stdout}`.replaceAll('\\', '/');
    const isBrokenTool = MODULE_FAILURE.test(output) && output.includes(`${GSPOT_PATHS.nodeModules}/`);
    return isBrokenTool ? `${text}\n${BROKEN_TOOL_ADVICE}` : text;
}

export function buildUnexplainedFailure(
    check: Check,
    tool: Tool,
    result: SpawnResult,
    file: string | undefined,
): Finding {
    const emptyOutputText = formatToolExit(tool.name, result);
    let text: string;
    if (file === undefined) text = formatToolOutput(result, emptyOutputText);
    else {
        const output = result.stderr.trim() === '' ? result.stdout.trim() : result.stderr.trim();
        const header =
            tool.finding_header_pattern === undefined ? undefined : new RegExp(tool.finding_header_pattern, 'u');
        text = output.split('\n').find((line) => line.trim() !== '' && header?.test(line) !== true) ?? emptyOutputText;
    }
    return {
        check: check.id,
        file: file === undefined ? '' : convertToPosixPath(file),
        message: addInstallAdvice(text, result),
        fixable: false,
    };
}

/**
Describe a crash by the error output of the tool, so the cause comes first. The report on stdout, such as the JSON
of a scanner that cannot reach its server, shows only when the tool printed no error, or with --verbose.
*/
export function formatCrash(
    planned: OutputCheck,
    result: SpawnResult,
    options: { verbose?: boolean | undefined },
): string {
    const failure = formatToolExit(planned.tool?.name ?? planned.check.id, result);
    const errors = options.verbose === true ? '' : formatToolOutput({ stdout: '', stderr: result.stderr }, '', options);
    const detail = errors === '' ? formatToolOutput(result, '', options) : errors;
    return detail === '' ? `${failure} and printed nothing.` : addInstallAdvice(`${failure}:\n${detail}`, result);
}

/**
Tell whether a tool exited with a code that its list leaves out. Exit 0 is always expected, and a tool with no list may
exit with any code.
*/
export function isUnlistedExit(code: number, exitCodes: readonly number[] | undefined): boolean {
    return code !== 0 && exitCodes !== undefined && !exitCodes.includes(code);
}

export function isReportedCrash(check: Check, tool: Tool | undefined, result: SpawnResult): boolean {
    if (isUnlistedExit(result.code, check.exit_codes)) return true;
    const pattern = tool?.crash_pattern;
    return pattern !== undefined && new RegExp(pattern, 'mu').test(`${result.stdout}\n${result.stderr}`);
}

/**
Keep the end of the output of a tool, or name the memory limit when the tool ran out of memory.
*/
export function formatToolOutput(
    result: Pick<SpawnResult, 'stdout' | 'stderr'>,
    emptyOutputText = NO_ERROR_OUTPUT_MESSAGE,
    options: { verbose?: boolean | undefined } = {},
): string {
    if (OUT_OF_MEMORY.test(result.stderr) || OUT_OF_MEMORY.test(result.stdout)) return OUT_OF_MEMORY_MESSAGE;
    return formatOutputTail(result, emptyOutputText, options);
}

/**
Name a tool and how it ended. Each message about a tool that failed opens with this phrase.
*/
export function formatToolExit(name: string, result: Pick<SpawnResult, 'code' | 'signal'>): string {
    return `${name} failed (${formatExit(result)})`;
}

export function formatCommandFailure(
    name: string,
    result: Pick<SpawnResult, 'code' | 'signal' | 'stdout' | 'stderr'>,
): string {
    return `${formatToolExit(name, result)}: ${formatToolOutput(result)}`;
}

/**
Return the findings that a tool reported, or stop the check when the tool exited nonzero and they hold none, because the
tool then failed instead of finding something.
*/
export function assertToolFindings<Found>(
    result: Pick<SpawnResult, 'code' | 'signal' | 'stdout' | 'stderr'>,
    findings: Found[],
    toolName: string,
): Found[] {
    if (result.code !== 0 && findings.length === 0)
        throw new CheckStop('error', formatCommandFailure(toolName, result));
    return findings;
}

export function buildMissingFileStop(path: string): CheckStop {
    return new CheckStop(
        'error',
        MISSING_GENERATED_FILE_MESSAGE.replace('<path>', () => path),
    );
}
