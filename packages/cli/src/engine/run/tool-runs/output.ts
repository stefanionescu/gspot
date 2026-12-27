import { statSync } from 'node:fs';
import type { Tool } from '#cli/types/manifests.ts';
import { measureSpan } from '#cli/engine/results.ts';
import type { ToolFolders } from '#cli/types/tools.ts';
import type { SpawnResult } from '#cli/types/system.ts';
import { FILE_PLACEHOLDER } from '#cli/config/engine.ts';
import { readUnlessMissing } from '#cli/system/paths.ts';
import { sep, join, relative, isAbsolute } from 'node:path';
import { CheckStop, GspotError } from '#cli/system/errors.ts';
import { OUTPUT_FORMATS, buildToolOutput, normalizeToolFindings } from '#cli/engine/outputs/formats.ts';

import {
    formatCrash,
    isReportedCrash,
    formatToolOutput,
    buildUnexplainedFailure,
} from '#cli/engine/run/tool-runs/failures.ts';
import type {
    Finding,
    CommandRun,
    CheckResult,
    OutputCheck,
    PlannedCheck,
    ParsedFindings,
    CommandLineOutput,
} from '#cli/types/engine.ts';

function setFindingFiles(parsed: Finding[], file: string | undefined): void {
    if (file === undefined) return;
    for (const finding of parsed) if (finding.file === '') finding.file = file;
}

function isOnDisk(file: string, roots: string[]): boolean {
    if (file === '') return false;
    return roots.some(
        (root) => readUnlessMissing(() => statSync(isAbsolute(file) ? file : join(root, file))) !== undefined,
    );
}

function isFindingExit(planned: OutputCheck, result: SpawnResult): boolean {
    if (result.end !== 'exited' || planned.configuration !== undefined) return false;
    return planned.check.exit_codes?.includes(result.code) === true;
}

function isSilentCrash(planned: OutputCheck, result: SpawnResult, parsed: Finding[], folders: ToolFolders): boolean {
    const { check } = planned;
    if (
        result.code === 0 ||
        check.runs === 'history' ||
        isFindingExit(planned, result) ||
        check.command?.includes(FILE_PLACEHOLDER) === true
    )
        return false;
    const output = check.output;
    return (
        OUTPUT_FORMATS[output.format].canNameFiles(output) &&
        parsed.every((finding) => finding.file !== '' && !isOnDisk(finding.file, [folders.cwd, folders.root]))
    );
}

function buildExitFinding(
    planned: OutputCheck,
    tool: Tool,
    { result, commandLine }: CommandLineOutput,
    file: string | undefined,
): Finding {
    const { check } = planned;
    if (!isFindingExit(planned, result)) return buildUnexplainedFailure(check, tool, result, file);
    const { batch = [] } = commandLine;
    const [first] = batch;
    let subject = '';
    if (first !== undefined)
        subject = batch.length === 1 ? ` for ${first}` : ` for ${String(batch.length)} files starting with ${first}`;
    const message = `${check.id} reported a problem${subject} (exit ${String(result.code)}) without details.`;
    return { check: check.id, file: file ?? '', message, fixable: false };
}

function formatReportRefusal(
    planned: OutputCheck,
    result: SpawnResult,
    refusal: string,
    options: { verbose?: boolean | undefined },
): string {
    const tail = formatToolOutput({ stdout: '', stderr: result.stderr }, '', options);
    if (tail === '') return refusal;
    const name = planned.tool?.name ?? planned.check.id;
    let opening = refusal;
    if (planned.check.output.format === 'json') {
        const exitText = result.signal === undefined ? `exit ${String(result.code)}` : `stopped by ${result.signal}`;
        opening = `${name} failed (${exitText}) without a JSON report:`;
    }
    return `${opening}\n${tail}`;
}

/**
Build the result of a command from the findings of its runs. After a run that exits 0, a finding with neither a file
nor a line is dropped, because it is a line of the tool's report and not a defect. A shipped check whose format names
no file keeps such findings, because its tool prints warnings and still exits 0. A command check from gspot.toml
does not, because its exit code says whether the command found something.
*/
export function buildCheckResult(
    { check, configuration }: Pick<PlannedCheck, 'check' | 'configuration'>,
    completion: { base: CheckResult; state: CommandRun; commandArguments: string[]; start: number | undefined },
): CheckResult {
    const { base, state, commandArguments, start } = completion;
    const output = check.output;
    const descriptor = OUTPUT_FORMATS[output.format];
    const isEveryFindingKept =
        state.failed || (configuration !== undefined && check.runs !== 'history' && !descriptor.canNameFiles(output));
    const findings = isEveryFindingKept
        ? state.findings
        : state.findings.filter((finding) => finding.file !== '' || finding.line !== undefined);
    const status = state.failed || findings.length > 0 ? 'failed' : 'passed';
    return { ...base, status, ...measureSpan(start), findings, command: commandArguments };
}

/**
A run that crashed, or that printed no report that gspot reads, gives a note instead of findings. A grouped run passes
in the findings of the parse that set its exit, so that its output is parsed once.
*/
export function parseCommandFindings(
    planned: OutputCheck,
    result: SpawnResult,
    folders: ToolFolders,
    options: { verbose?: boolean | undefined; findings?: Finding[] | undefined },
): ParsedFindings {
    const { check } = planned;
    if (isReportedCrash(check, planned.tool, result)) return { note: formatCrash(planned, result, options) };
    try {
        let parsed = options.findings;
        if (parsed === undefined) {
            const output = buildToolOutput(check, result.stdout, result.stderr, folders);
            parsed = normalizeToolFindings(check, OUTPUT_FORMATS[check.output.format].parse(output), folders);
        }
        return isSilentCrash(planned, result, parsed, folders)
            ? { note: formatCrash(planned, result, options) }
            : { findings: parsed };
    } catch (error) {
        if (error instanceof CheckStop || (error instanceof GspotError && error.code === 'tool'))
            return { note: formatReportRefusal(planned, result, error.message, options) };
        throw error;
    }
}

export function addCommandLine(
    planned: PlannedCheck,
    tool: Tool,
    output: CommandLineOutput,
    commandRun: CommandRun,
): void {
    const { commandLine, result, findings } = output;
    let file: string | undefined;
    if (commandLine.file !== undefined) {
        const relativePath = relative(commandRun.root, join(commandRun.cwd, commandLine.file));
        file = sep === '/' ? relativePath : relativePath.split(sep).join('/');
    }
    setFindingFiles(findings, file);
    if (result.code !== 0) {
        commandRun.failed = true;
        if (findings.length === 0) findings.push(buildExitFinding(planned, tool, output, file));
    }
    commandRun.findings.push(...findings);
}
