import type { z } from 'zod';
import type { TrackedFile } from '#cli/types/repository.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import type { GeneratedFile, ProcessFailure } from '#cli/types/tools.ts';
import type { Check, CheckOutput, ConfigTargets } from '#cli/types/manifests.ts';
import type { osvPackageSchema, reportedTypoSchema } from '#cli/schemas/engine.ts';
import type { SpawnResult, SpawnOptions, TemporaryFolder } from '#cli/types/system.ts';
import type { Finding, CommandLaunch, CheckRunOptions } from '#cli/types/engine/run.ts';

export type CopyPlan = {
    root: string;
    target: string;
    files: Iterable<string>;
    dependencies: string[];
    cancelSignal?: AbortSignal | undefined;
};

export type CopyPaths = { paths: string[]; dependencies: string[] };

export type DeclarationDependencies = { copies: string[]; mismatched: boolean };

export type RevisionCopy = TemporaryFolder & {
    tree: string;
    unreadablePaths: string[];
    dependencyNote?: string;
};

export type RevisionDependencies = { dependencies: string[]; dependencyNote?: string };

export type ToolOutput = OutputPaths & {
    check: string;
    stdout: string;
    text: string;
    output: CheckOutput;
};

export type OutputPaths = { cwd: string; root: string };

export type ParsingCheck = Pick<Check, 'id' | 'runs' | 'output' | 'fix'>;

export type OutputParser = {
    parse: (output: ToolOutput) => Finding[];
    namesFiles: (output: CheckOutput) => boolean;
    namesRules: (output: CheckOutput) => boolean;
};

export type ReportedTypo = z.infer<typeof reportedTypoSchema>;

export type OsvPackage = z.infer<typeof osvPackageSchema> & { file: string; line: number };

export type ToolProcessResult = { result: SpawnResult; failure: ProcessFailure | undefined };

export type CheckToolOptions = Pick<CommandLaunch, 'cwd'> &
    Partial<Pick<CommandLaunch, 'env'>> &
    Pick<SpawnOptions, 'stdin'> & { exitCodes?: readonly number[] };

export type CommandCheckOptions = Pick<CheckRunOptions, 'verbose' | 'command'> & {
    root?: string | undefined;
    cwd?: string | undefined;
    files?: TrackedFile[];
};

export type CommandArgument = string | { file: true };

export type Substitutions = {
    files: string[];
    scopePath: string;
    root: string;
    messageFile?: string;
};

export type CommandLine = { commandArguments: string[]; file?: string };

export type CommandSetup = {
    root: string;
    cwd: string;
    files: string[];
    env: Record<string, string>;
    substitutions: Substitutions;
};

export type CommandRun = { root: string; cwd: string; findings: Finding[]; failed: boolean };

export type CommandLineOutput = { commandLine: CommandLine; result: SpawnResult; findings: Finding[] };

export type ParsedFindings = { findings: Finding[]; note?: undefined } | { findings?: undefined; note: string };

export type OutputCheck = Pick<PlannedCheck, 'check' | 'tool'>;

export type CommandBatch = { files: TrackedFile[]; command: string[] };

export type ConfigGeneration = ConfigTargets & { files: GeneratedFile[] };
