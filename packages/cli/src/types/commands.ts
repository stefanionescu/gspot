import type { z } from 'zod';
import type { Session, ToolFolders } from '#cli/types/tools.ts';
import type { COMMAND_HELP } from '#cli/config/commands/help.ts';
import type { CHECK_INPUT_HOOKS } from '#cli/config/manifests.ts';
import type { PlannedInit, InitOptions, CarryoverRow } from '#cli/types/generation.ts';
import type { RunCache, CommandResult, CanceledCommandJson } from '#cli/types/system.ts';
import type { RunReport, StageFilter, RunSelection, SessionOptions } from '#cli/types/engine.ts';
import type { PushRevision, UntrackedFiles, PushedRevisions, RepositoryListing } from '#cli/types/repository.ts';

import type {
    Level,
    Setting,
    Settings,
    TomlTable,
    IgnoreRecord,
    SettingsFile,
    InheritedSetting,
    ParsedSettingValue,
} from '#cli/types/settings.ts';
import type {
    initReportSchema,
    pushReportSchema,
    scanReportSchema,
    scanCategorySchema,
    installReportSchema,
    settingsEditReportSchema,
} from '#cli/schemas/commands/reports.ts';
import type {
    ciStateSchema,
    doctorToolSchema,
    checkIgnoreSchema,
    doctorReportSchema,
    settingsListSchema,
    pathExplanationSchema,
    checkExplanationSchema,
    configurationsListSchema,
    settingExplanationSchema,
    lintRuleExplanationSchema,
    configurationExplanationSchema,
} from '#cli/schemas/commands/lookup.ts';

export type ArgumentDefinition = { term: string; choices?: readonly string[]; defaultValue?: string };

type RawInput<Arguments, Flags> = { arguments: Arguments; flags: Flags; cwd: string };

export type OptionDefinition = {
    flags: string;
    choices?: readonly string[];
    required?: boolean;
    list?: string;
    repeats?: true;
};

export type CommandDefinition<
    Arguments extends readonly unknown[] = readonly unknown[],
    Flags = object,
    Input = RawInput<Arguments, Flags>,
> = {
    name: keyof typeof COMMAND_HELP;
    arguments?: readonly ArgumentDefinition[];
    options?: readonly OptionDefinition[];
    /**
    Refuse to run when the repository pins a gspot version other than this one.
    */
    checksPin?: true;
    /**
    Mark a command whose values can start with `-`, so that an unknown option error says to put `--` before such a
    value.
    */
    dashValues?: true;
    /**
    Begin the report of the command, and return the function that ends it.
    */
    report?(): (() => void) | undefined;
    parse?(raw: RawInput<Arguments, Flags>): Input;
    run(input: Input & ToolFolders): Promise<CommandResult<object>>;
};

export type AnyCommandDefinition = CommandDefinition<readonly unknown[], object, object>;

export type ScopeFlags = { scope?: string | undefined };

export type ReasonFlags = ScopeFlags & { reason?: string | undefined };

export type IgnoreFlags = Pick<IgnoreRecord, 'reason' | 'rule' | 'paths'>;

export type InitFlags = { from?: string; configurations?: string[]; level?: Level };

export type IgnoreOptions = ToolFolders & Pick<IgnoreRecord, 'check' | 'paths' | 'rule' | 'reason'>;

export type InstallCommandJson = z.infer<typeof installReportSchema>;

export type SetOptions = ToolFolders & {
    key: string;
    values: string[];
    reason?: string | undefined;
    scopePath?: string | undefined;
};

export type SettingReasonContext = {
    options: SetOptions;
    setting: Setting;
    change: ParsedSettingValue;
    joined: unknown;
    previous: InheritedSetting | undefined;
    shippedDefault: unknown;
};

export type IgnoreTarget = { unmatched: string; removed: string };

export type UnsetOptions = ToolFolders & { key: string; keys: string[]; scopePath?: string | undefined };

export type InitJson = z.infer<typeof initReportSchema>;

export type ConfigurationsOptions = ToolFolders & {
    configurations: string[];
    scopePath?: string | undefined;
};

export type RemoveOptions = ConfigurationsOptions & { reason: string };

export type ConfigurationChange = {
    action: string;
    changed: string[];
    where: string;
    unchanged: string[];
    state: string;
};

export type EditContext = {
    root: string;
    file: SettingsFile;
    settings: Settings;
    cache: RunCache;
    listing: RepositoryListing;
};

export type SettingsEditContext = EditContext & { session: Session; scopePath: string; scopeTable: TomlTable };

export type SettingsEditOptions = {
    summary: string;
    unchangedSummary?: string;
    notes?: string[];
};

export type SettingsEditReport = z.infer<typeof settingsEditReportSchema>;

export type PushReport = z.infer<typeof pushReportSchema>;

type PushInput = { stdin: string; remote?: string };

export type RevisionCheck = { revision: PushRevision; cleanHead: CleanHead | undefined };

export type RevisionCheckResult = CommandResult<RunReport> | { skipped: PushedRevisions['skipped'][number]['reason'] };

export type CheckOptions = {
    hook?: CheckHook | undefined;
    cwd: string;
    only?: string[] | undefined;
    skip?: string[] | undefined;
    paths: string[];
    staged: boolean;
    push?: PushInput | undefined;
    base?: string | undefined;
    fix: boolean;
    stage?: StageFilter | undefined;
    messageFile?: string | undefined;
    messageArgument?: string | undefined;
    verbose: boolean;
    session?: Pick<SessionOptions, 'toolCache' | 'settings' | 'listing'>;
};

export type RevisionSource = {
    session: Pick<SessionOptions, 'workTree' | 'untracked' | 'unreadablePaths'>;
    selection: RunSelection & { content: 'index' | 'commit' };
    started?: Date;
    dependencyNote?: string;
    missingToolsNote?: string;
};

type CheckHook = (typeof CHECK_INPUT_HOOKS)[number];

export type ReportOptions = Pick<CheckOptions, 'verbose'>;

export type CheckFlags = {
    only?: string[];
    skip?: string[];
    staged?: boolean;
    base?: string;
    fix?: boolean;
    hook?: CheckHook;
    verbose?: boolean;
};

export type CheckCommandJson = RunReport | PushReport | CanceledCommandJson;

export type ConfigurationsListJson = z.infer<typeof configurationsListSchema>;

export type SettingsListJson = z.infer<typeof settingsListSchema>;

export type DoctorTool = z.infer<typeof doctorToolSchema>;

export type DoctorReport = z.infer<typeof doctorReportSchema>;

export type CiState = z.infer<typeof ciStateSchema>;

export type ExplainOptions = ToolFolders & { subject: string; rule: string | undefined; verbose: boolean };

export type Explanation = { subject: string; text: string } & (
    | { kind: 'check'; facts: CheckExplanation }
    | { kind: 'lint-rule'; facts: LintRuleExplanation }
    | { kind: 'configuration'; facts: ConfigurationExplanation }
    | { kind: 'setting'; facts: SettingExplanation }
    | { kind: 'path'; facts: PathExplanation }
);

export type CheckExplanation = z.infer<typeof checkExplanationSchema>;

export type LintRuleExplanation = z.infer<typeof lintRuleExplanationSchema>;

type SettingExplanation = z.infer<typeof settingExplanationSchema>;

export type ExplainedSetting = { setting: Setting; text: string; scopes: SettingExplanation['scopes'] };

export type CheckIgnore = z.infer<typeof checkIgnoreSchema>;

export type PathExplanation = z.infer<typeof pathExplanationSchema>;

export type SettingScope = {
    scopePath: string;
    shipped: unknown;
    inherited: InheritedSetting | undefined;
    readBy: string[];
};

export type ConfigurationExplanation = z.infer<typeof configurationExplanationSchema>;

export type ScanCategory = z.infer<typeof scanCategorySchema>;

export type ScanReport = z.infer<typeof scanReportSchema>;

export type ScanInput = {
    options?: InitOptions;
    planned: PlannedInit;
    session: Session;
    report: RunReport;
    toolBytes: number;
    ruleRows: CarryoverRow[];
    leftOut: string[];
};

export type ScanSection = { title: string; rows: string[] };

export type DoctorStates = {
    hooks: string;
    ci: string;
    broken: DoctorTool[];
    commandPrograms: ReadonlySet<string>;
    systemTools: ReadonlySet<string>;
    toolsWithoutMise: ReadonlySet<string>;
    notes: string[];
};

export type CleanHead = { hash: string; untracked: UntrackedFiles };
