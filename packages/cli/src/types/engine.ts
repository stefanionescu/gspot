import type { z } from 'zod';
import type { Scope, Settings, IgnoreRecord } from '#cli/types/settings.ts';
import type { Tool, Check, CheckOutput, Configuration, ConfigTargets } from '#cli/types/manifests.ts';
import type { SKIP_CAUSES, STAGE_FILTERS, CHECK_STATUSES, COMPARED_CONTENTS } from '#cli/config/engine.ts';
import type { StartRunner, TrackedFile, UntrackedFiles, RepositoryListing } from '#cli/types/repository.ts';

import type {
    RunCache,
    FileSystem,
    SpawnResult,
    MissingKind,
    FileContents,
    SpawnOptions,
    TemporaryFolder,
} from '#cli/types/system.ts';
import type {
    Session,
    ScopeCheck,
    SessionBase,
    ToolFolders,
    GeneratedFile,
    ProcessFailure,
    RuleExplanations,
} from '#cli/types/tools.ts';
import type {
    findingSchema,
    fixReportSchema,
    fixResultSchema,
    runReportSchema,
    checkStateSchema,
    osvPackageSchema,
    reportedTypoSchema,
    reportedCheckSchema,
} from '#cli/schemas/engine.ts';

type SkipCause = (typeof SKIP_CAUSES)[number];

export type Skip = { cause: SkipCause; note: string };

export type RunSelection = {
    content: (typeof COMPARED_CONTENTS)[number] | 'message';
    reference?: string | undefined;
    base?: string | undefined;
    paths?: string[] | undefined;
    commits?: string[] | undefined;
    range?: string[] | undefined;
    shallow?: boolean | undefined;
    messageFile?: string | undefined;
    messageArgument?: string | undefined;
    unstagedChanges?: number | undefined;
};

export type CheckState = z.infer<typeof checkStateSchema>;

export type PlanOptions = {
    stage: StageFilter | 'any';
    keepLevelOff?: boolean | undefined;
    only?: string[] | undefined;
    skip?: string[] | undefined;
    paths?: string[] | undefined;
    selection?: RunSelection | undefined;
};

export type ScopePlanContext = {
    session: SessionBase & Pick<Session, 'toolConfigurations'>;
    scope: Scope;
    options: PlanOptions;
    narrowedPaths: Set<string> | undefined;
    children: string[];
    inventory: PlanInventory;
};

export type PlanInventory = {
    narrowedFiles: TrackedFile[] | undefined;
    scopeFiles: Map<string, TrackedFile[]>;
    // Keyed by the scope path and the child scopes, which differ between the configurations of one scope.
    ownFiles: Map<string, TrackedFile[]>;
};

/**
A check as the plan decides it, which the run reads. `command` is the manifest command after the coverage choice, and
`children` are the nested scopes whose files a check that runs per scope leaves out: each nested scope, apart from one
whose tests this check runs.
*/
export type PlannedCheck = ScopeCheck & {
    files: TrackedFile[];
    skip?: Skip | undefined;
    triggerPaths: string[];
    narrowedPaths?: ReadonlySet<string>;
    narrowedLinks?: string[] | undefined;
    command: string[] | undefined;
    secondaryTools: string[];
    children: string[];
};

export type ShippedPlannedCheck = PlannedCheck & { configuration: Configuration };

export type CommandFix = (
    session: CheckSession,
    planned: PlannedCheck,
    fileSystem: FileSystem,
    run: () => Promise<void>,
) => Promise<{ refused: string[]; note: string } | undefined>;
export type FixerPlannedCheck = PlannedCheck & {
    fixCommand?: CommandFix | undefined;
    check: Omit<Check, 'fix'> & { fix: [string, ...string[]] };
};

export type StageFilter = (typeof STAGE_FILTERS)[number];

export type SettingReader = { check: string; enabled: boolean; note?: string };

export type PrettierPlugin = {
    name: string;
    module: string;
    overrides: Array<{ files: string; options: Record<string, unknown> }>;
};

export type CheckDescription = {
    toolName: string | undefined;
    tools: string[];
    programs: string[];
    systems: string[] | undefined;
    needs: NonNullable<Check['needs']>;
    minVersions: Record<string, string>;
    turnOff: { paths: string | null; rule: string | undefined };
    suppression: Tool['suppression'];
    crashPattern: string | undefined;
};

export type SessionOptions = {
    offline?: boolean;
    rerun?: string;
    workTree?: string;
    cache?: RunCache | undefined;
    toolCache?: RunCache | undefined;
    listing?: RepositoryListing | undefined;
    untracked?: UntrackedFiles | undefined;
    settings?: Settings | undefined;
    unreadablePaths?: string[] | undefined;
    resources?: Disposable[];
    cancelSignal?: AbortSignal | undefined;
    startRunner?: StartRunner | undefined;
};

export type Finding = z.infer<typeof findingSchema>;

export type CheckFinding = Omit<Finding, 'check' | 'fixable'> & { fixable?: boolean };

export type FinishedRun = {
    session: Session;
    options: Run['options'];
    comparison: RunReport['comparison'];
    started: Date;
    plannedChecks: PlannedCheck[];
    active: PlannedCheck[];
    results: CheckResult[];
    fixes: FixReport | undefined;
    codes: Run['codes'];
};

export type FixFiles = Map<string, FileContents | undefined>;

export type FixReport = z.infer<typeof fixReportSchema>;

export type FixResult = z.infer<typeof fixResultSchema>;

export type FixJob = {
    planned: FixerPlannedCheck;
    contents: FixFiles;
    result: FixResult;
};
export type PendingFix = { job: FixJob; planned: FixerPlannedCheck };

export type FixRun = { result: FixResult; contents?: FixFiles };

export type CheckProgress = {
    finished: number;
    total: number;
    comparison: RunReport['comparison'];
} & (
    | ({ kind: 'finished' } & Pick<CheckResult, 'check' | 'scope' | 'duration'>)
    | { kind: 'running'; running: Array<Pick<CheckResult, 'check' | 'scope'>>; elapsed: number }
);

export type PlanAfterFixes = {
    session: CheckSession;
    plannedChecks: PlannedCheck[];
    codes: Run['codes'];
    fixes: FixReport | undefined;
};

/**
One run of the planned checks. Its codes are keyed by check ID, because the plan after the fixes holds new planned
checks, and it reads the codes that the fixes read. The hiding ignores are those whose rule names the fingerprint of a
finding that they hid, in any scope.
*/
export type Run = {
    session: CheckSession;
    options: RunOptions & { stage: StageFilter; fix: boolean; cwd: string; pathArguments: string[] };
    comparison: RunReport['comparison'];
    codes: ReadonlyMap<string, CheckCode | undefined>;
    progress: { finished: number; total: number; unfinished: Set<PlannedCheck> };
    hidingIgnores: Set<IgnoreRecord>;
};

export type RunOptions = Omit<PlanOptions, 'stage'> & {
    generation: CheckGeneration;
    selectCheckCode: (check: Check) => CheckCode | undefined;
    started?: Date | undefined;
    stage?: StageFilter | undefined;
    onProgress?: ((progress: CheckProgress) => void) | undefined;
    cwd?: string | undefined;
    pathArguments?: string[] | undefined;
    fix?: boolean | undefined;
    verbose?: boolean | undefined;
};

export type RunReport = z.infer<typeof runReportSchema>;

export type RunResult = { report: RunReport; fixes?: FixReport };

export type CheckStatus = (typeof CHECK_STATUSES)[number];

export type PrerequisiteFailure = {
    status: Extract<CheckStatus, 'missing' | 'canceled'>;
    note: string;
    missing?: MissingKind;
};

export type CheckCode = (
    { check: BuiltInCheck; fix?: BuiltInFix; run?: never } | { run?: CheckRun; check?: never; fix?: never }
) & {
    fixCommand?: CommandFix;
    selectFixFiles?: (
        session: CheckSession,
        planned: PlannedCheck,
        plannedChecks: PlannedCheck[],
    ) => Promise<TrackedFile[]>;
    explanations?: RuleExplanations;
    // The shape of the fingerprint that names the object of each finding. `gspot ignore --rule` takes a value of this
    // shape in place of a rule, and a run of every file reports an ignore of such a value that hid no finding.
    fingerprint?: RegExp;
    // A change appears only while comparing two revisions. Its approval must match that change and cannot go stale.
    changeTargets?: Readonly<Record<string, RegExp>>;
};

/**
Fix what a built-in check reports in one planned run of it, and return the paths it changed. `gspot check --fix` runs
it in the working tree, before the fixer commands.
*/
export type BuiltInFix = (session: CheckSession, planned: PlannedCheck) => Promise<string[]>;

type CheckRun = (
    session: CheckSession,
    planned: ShippedPlannedCheck,
    options: CheckRunOptions,
) => CheckResult | Promise<CheckResult>;

export type CheckRunOptions = {
    active?: readonly PlannedCheck[];
    verbose?: boolean | undefined;
};

export type BuiltInCheckResult = { findings: CheckFinding[]; files: string[]; notes?: string[] };

export type BuiltInCheck = (
    session: CheckSession,
    planned: PlannedCheck,
    options: CheckRunOptions,
) => CheckFinding[] | BuiltInCheckResult | Promise<CheckFinding[] | BuiltInCheckResult>;

export type CheckResult = z.infer<typeof reportedCheckSchema> & {
    span?: { start: number; end: number };
    reportNotes?: readonly string[];
};

export type CommandLaunch = ToolFolders & {
    commandArguments: string[];
    commandLines: CommandLine[];
    env: Record<string, string>;
};

export type StaleFile = {
    diff?: string;
    path: string;
    kind: 'changed' | 'absent' | 'stray';
};

export type CheckGeneration = {
    buildConfigs: (session: Session) => ConfigTargets;
    listStaleFiles: (session: Session, options: Pick<CheckRunOptions, 'verbose'>) => StaleFile[];
    listWrittenGlobs: (session: Session) => string[];
    writeStaleFiles: (session: Session) => Promise<string[]>;
};

export type CheckSession = Session & {
    generation: CheckGeneration;
    selection?: RunSelection | undefined;
};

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

export type ToolOutput = ToolFolders & {
    check: string;
    stdout: string;
    text: string;
    output: CheckOutput;
};

export type ParsingCheck = Pick<Check, 'id' | 'runs' | 'output' | 'fix'>;

export type OutputParser = {
    parse: (output: ToolOutput) => Finding[];
    canNameFiles: (output: CheckOutput) => boolean;
    canNameRules: (output: CheckOutput) => boolean;
};

export type ReportedTypo = z.infer<typeof reportedTypoSchema>;

export type OsvPackage = z.infer<typeof osvPackageSchema> & { file: string; line: number };

export type ToolProcessResult = { result: SpawnResult; failure: ProcessFailure | undefined };

export type CheckToolOptions = Pick<CommandLaunch, 'cwd'> &
    Partial<Pick<CommandLaunch, 'env'>> &
    Pick<SpawnOptions, 'stdin'> & { exitCodes?: readonly number[] };

export type CommandCheckOptions = Pick<CheckRunOptions, 'verbose'> & {
    command?: string[];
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

export type CommandLine = { commandArguments: string[]; file?: string; batch?: string[] };

export type CommandSetup = ToolFolders & {
    files: string[];
    env: Record<string, string>;
    substitutions: Substitutions;
};

export type CommandRun = ToolFolders & { findings: Finding[]; failed: boolean };

export type CommandLineOutput = { commandLine: CommandLine; result: SpawnResult; findings: Finding[] };

export type ParsedFindings = { findings: Finding[]; note?: undefined } | { findings?: undefined; note: string };

export type OutputCheck = Pick<PlannedCheck, 'check' | 'tool' | 'configuration'>;

export type CommandBatch = { files: TrackedFile[]; command: string[] };

export type ConfigGeneration = ConfigTargets & { files: GeneratedFile[] };
