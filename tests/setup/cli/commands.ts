import { join } from 'node:path';
import { expect } from 'bun:test';
import { Readable } from 'node:stream';
import { runProgram } from '#cli/main.ts';
import { readFile } from 'node:fs/promises';
import type { RunReport } from '#cli/types/engine.ts';
import { compareText } from '#cli/system/text/order.ts';
import { readTree } from '#tests/setup/system/files.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { readHeadCommit } from '#tests/setup/system/git.ts';
import { SETTINGS_FILE } from '#cli/config/repository/files.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { captureTerminal } from '#tests/setup/system/terminal.ts';
import { options as outputOptions } from '#cli/system/terminal.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { REPOSITORY_ROOT } from '#tests/setup/runner/run-folder.ts';
import { overrideEnvironment } from '#tests/setup/system/environment.ts';
import type { ErrorCode, SpawnOptions, CommandFailureJson } from '#cli/types/system.ts';
import type { Sandbox, SampleRun, FindingRow, StdinOptions, ProcessOutput } from '#tests/types/setup.ts';

export const CLI_BIN = join(REPOSITORY_ROOT, 'packages/cli/src/bin.ts');

/**
A syntactically valid report can disagree with the exit status of the CLI.
*/
export function parseRunResult(result: ProcessOutput): ProcessOutput & SampleRun {
    const report = runReportSchema.parse(JSON.parse(result.stdout));
    if (result.code !== report.exitCode)
        throw new Error(`Check exited ${String(result.code)} but reported ${String(report.exitCode)}.`);
    return { ...result, report };
}

/**
Reject empty reports and skipped checks before testing the selected checks and scopes.
*/
export function parsePassingReport(result: ProcessOutput): RunReport {
    if (result.code !== 0) throw new Error(`Check exited ${String(result.code)}. ${result.stderr}${result.stdout}`);
    const { report } = parseRunResult(result);
    if (
        report.failed.length > 0 ||
        report.checks.length === 0 ||
        report.checks.some(({ status, findings }) => status !== 'passed' || findings.length > 0)
    )
        throw new Error(`Expected only passing checks. ${result.stdout}`);
    const checks = report.checks.toSorted(
        (left, right) => compareText(left.check, right.check) || compareText(left.scope, right.scope),
    );
    return { ...report, checks };
}

export function listFindingRows(report: RunReport): FindingRow[] {
    return report.checks.flatMap(({ findings }) => findings.map(({ file, line, rule }) => ({ file, line, rule })));
}

/**
Run gspot in this process over a folder with color off and CI set, and capture what it writes. The command gets the
folder as an argument, so the process folder stays as it is. It restores the environment variables it sets.
*/
export async function runGspot(
    cwd: string,
    commandArguments: readonly string[],
    environment: Record<string, string> = {},
    options: StdinOptions = {},
): Promise<ProcessOutput> {
    using output = captureTerminal();
    const { stdout, stderr } = output;
    const variables: Record<string, string> = { ...GSPOT_ENVIRONMENT, ...environment };
    const previousOptions = { ...outputOptions };
    const stdin = Object.getOwnPropertyDescriptor(process, 'stdin')!;
    using _environment = overrideEnvironment(variables);
    try {
        if (options.stdin !== undefined)
            Object.defineProperty(process, 'stdin', {
                value: Readable.from([Buffer.from(options.stdin)]),
                configurable: true,
            });
        const code = await runProgram([...commandArguments], cwd);
        return { code, stdout: stdout.join(''), stderr: stderr.join('') };
    } finally {
        Object.assign(outputOptions, previousOptions);
        Object.defineProperty(process, 'stdin', stdin);
    }
}

export async function spawnGspot(
    cwd: string,
    commandArguments: readonly string[],
    options: Pick<SpawnOptions, 'stdin'> = {},
): Promise<ProcessOutput> {
    const command = [process.execPath, CLI_BIN, ...commandArguments];
    const result = await spawnCommand(command, { cwd, env: { ...GSPOT_ENVIRONMENT }, ...options });
    if (result.end !== 'exited')
        throw new Error(`The gspot process stopped (${result.signal ?? result.end}). ${result.stderr}`);
    return result;
}

export async function readSuppressionResults(
    root: string,
    paths: readonly string[],
    reported: ReadonlySet<string>,
): Promise<Array<{ path: string; suppressed: boolean; directives: Array<Pick<FindingRow, 'line' | 'rule'>> }>> {
    const output = await spawnGspot(root, ['check', '--only', 'gspot/suppressions', '--json']);
    const { report } = parseRunResult(output);
    const findings = report.checks.flatMap((check) => check.findings);
    return paths.map((path) => ({
        path,
        suppressed: !reported.has(path),
        directives: findings.filter((finding) => finding.file === path).map(({ line, rule }) => ({ line, rule })),
    }));
}

export async function runGspotStep(sandbox: Sandbox, commandArguments: readonly string[]): Promise<ProcessOutput> {
    const result = await sandbox.run(sandbox.root, commandArguments);
    if (result.code !== 0) {
        const message = `gspot ${commandArguments.join(' ')} failed in ${sandbox.root}:\n${result.stdout}${result.stderr}`;
        throw new Error(message);
    }
    return result;
}

/**
Run gspot as the pre-push hook with Git's refs on stdin, then read the commit and the files left in the working tree.
*/
export async function runPushCommand(
    root: string,
    commandArguments: readonly string[],
    stdin: string,
): Promise<ProcessOutput & { tree: { head: string | undefined; settings: string; changed: string } }> {
    const result = await runGspot(root, commandArguments, {}, { stdin });
    const tree = {
        head: readHeadCommit(root),
        settings: await readFile(join(root, SETTINGS_FILE), 'utf8'),
        changed: await readFile(join(root, 'changed.sh'), 'utf8'),
    };
    return { ...result, tree };
}

export async function assertRefusalWithoutWrites(
    root: string,
    commandArguments: readonly string[],
    error: ErrorCode,
): Promise<CommandFailureJson> {
    const before = await readTree(root);
    const structured = await runGspot(root, [...commandArguments, '--json']);
    expect(structured.code, structured.stdout + structured.stderr).toBe(2);
    const failure = JSON.parse(structured.stdout) as CommandFailureJson;
    expect(failure).toMatchObject({ error });
    expect(await readTree(root)).toStrictEqual(before);
    return failure;
}
