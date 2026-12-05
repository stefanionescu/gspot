import type { z } from 'zod';
import type { SessionOptions } from '#cli/types/engine.ts';
import type { TextRange, FileContents } from '#cli/types/system.ts';
import type { PRINTED_RULE_TOOLS } from '#cli/config/generation/setup.ts';
import type { FROZEN_INSTALLS } from '#cli/config/repository/projects.ts';
import type { Tool, Config, Configuration, ConfigTargets } from '#cli/types/manifests.ts';
import type { Session, Generation, GeneratedFile, ExecutableSearch } from '#cli/types/tools.ts';
import type { Level, Scope, Settings, TomlTable, AvailableSettings } from '#cli/types/settings.ts';
import type { ConfigOwner, IgnoreSection, SourcedConfig } from '#cli/types/configurations/shared.ts';
import type { CI_PINS, GITHUB_EVENT_BASES, GITLAB_EVENT_BASES } from '#cli/config/generation/builders.ts';

import type {
    initPlanSchema,
    initFileRowSchema,
    ruffOptionsSchema,
    carryoverRowSchema,
    generatedFilesSchema,
    leftOutSettingSchema,
    prettierSettingsSchema,
} from '#cli/schemas/generation.ts';
import type {
    WritePlan,
    Repository,
    LintCommand,
    ManagedKeys,
    ScopeFolder,
    StartRunner,
    TrackedFile,
    RepositorySetup,
    ConflictingConfig,
    PackageManagerPin,
    ConfigurationEvidence,
    ProposedConfigurations,
} from '#cli/types/repository.ts';

export type OwnedConfig = { config: Config; owner: ConfigOwner };

export type PlannedPointerField = {
    scope: Scope;
    configuration: Configuration;
    tool: Tool;
    consumed: boolean;
    paths: ReadonlySet<string>;
    configs: ConfigTargets;
    scopePaths: string[];
};

export type OwnedSourceFile = OwnedConfig & { config: SourcedConfig };

export type BuiltConfig = OwnedSourceFile & {
    file: GeneratedFile;
    companions: GeneratedFile[];
};

export type ConfigBuildState = {
    ignoreSections: IgnoreSection[];
    targets: Map<string, Map<string, string>>;
    files: Map<string, GeneratedFile>;
    failures: Map<string, Map<string, Error>>;
};

export type UsedNames = { tools: Set<string>; checks: Set<string> };

export type GeneratedFilesReport = z.infer<typeof generatedFilesSchema>;

/**
The writes that bring the generated files of a repository up to date, one list per kind of plan. `expected` holds the
paths of the generated files, of the files that hold a managed key or block, and of the lockfiles of the tool projects.
*/
export type GeneratedWritePlans = {
    expected: ReadonlySet<string>;
    replacements: WritePlan[];
    managedKeys: WritePlan[];
    blocks: WritePlan[];
    removals: WritePlan[];
};

export type ActionPin = { name: string; sha: string; version: string };

export type Pipeline = {
    version: string;
    node: string;
    packageManager?: PackageManagerPin | undefined;
    setupCommand?: NonNullable<Settings['ci']>['setup_command'];
    projectInstall: string[];
    operatingSystems: Array<keyof (typeof CI_PINS)['githubRunners']>;
    testChecks: string[];
};

export type JobCommand = { command: string; isComparingBase: boolean };

export type GitlabJob = {
    tools: readonly string[];
    install: readonly string[];
    checks: readonly string[];
    stage?: string;
    cache: { key: { files: readonly string[] }; paths: readonly string[] };
};

export type CiReference = {
    baseVariable: string;
    timeoutMinutes: number;
    bases: { github: typeof GITHUB_EVENT_BASES; gitlab: typeof GITLAB_EVENT_BASES };
    exampleTestChecks: readonly string[];
    pipelines: Array<{ label: string; steps: string; github: string; gitlab: string }>;
};

export type FrozenLockfile = keyof typeof FROZEN_INSTALLS;

export type RuleFile = {
    path: string;
    target: string;
    content: string;
    scopes: string[];
};

export type AgentsBlockContent = {
    files: RuleFile[];
    startCommand: string;
    hasOwnTitle: boolean;
    hooksEnabled: boolean;
};

export type RuleFileSection = {
    start: number;
    end: number;
    depth: number;
    marker: TextRange | undefined;
};

export type InitScan = {
    template?: Template | undefined;
    repository: Repository;
    repositorySetup: RepositorySetup;
    configurations: ProposedConfigurations;
    scopes: Array<Pick<Scope, 'path' | 'configurations'>>;
    everySelected: Configuration[];
    conflicts: ConflictingConfigs;
    pinPath?: string | undefined;
    lintCommands: LintCommand[];
    carryover: CarryoverRow[];
    crlfPaths: string[];
};

export type InitPlan = z.infer<typeof initPlanSchema>;

export type CarryoverRow = z.infer<typeof carryoverRowSchema>;

export type RuleRead = {
    definition: Omit<(typeof PRINTED_RULE_TOOLS)[number], 'gspotArguments'> & { gspotArguments: readonly string[] };
    path: string;
    others: string[];
    text: string;
    sample: string;
    user: RuleTable | undefined;
};

export type Carryover = { settings: TomlTable; rows: CarryoverRow[] };

export type CarryoverSection = { tools: TomlTable; ignore: readonly TomlTable[]; rows: readonly CarryoverRow[] };

export type ToolCarryoverInput = {
    setting: 'markdownlint' | 'commitlint';
    check: string;
    tool: string;
    path: string;
    compared: ComparedRules;
    options: Map<string, unknown>;
    dropped: readonly string[];
};

export type MarkdownlintConfig = { path: string; rules: Record<string, unknown>; dropped: readonly string[] };

export type CarryoverInput = {
    repository: Repository;
    conflictingConfigs: ConflictingConfig[];
    session: Session;
    tools: ReadonlySet<string>;
    prettierScripts: PrettierScripts;
    formatSources: FormatSources;
    trackedPaths: readonly string[];
    templateIgnore: readonly TomlTable[];
};

export type PlannedSettings = { carryover: Carryover; settingsText: string; settings: Settings; session: Session };

export type RuleState = { on: boolean; options: unknown[] };

export type RuleTable = Map<string, RuleState>;

export type RuleComparison = {
    check: string;
    user: RuleTable;
    lookup: (rule: string) => RuleState | undefined;
};

export type ComparedRules = {
    covered: number;
    options: Map<string, unknown[]>;
    weakened: string[];
    added: string[];
};

export type RuffRuleInput = { path: string; options: RuffOptions; shipped: string[] };

export type RuffRules = {
    rules: string[];
    ignores: Array<{ rule: string; file: string | undefined }>;
    row: CarryoverRow;
};

export type PrintedRules = {
    root: string;
    tool: string;
    search: ExecutableSearch;
    commandArguments: string[];
    hasSeverity: boolean;
};

export type ConflictSearch = { tools: Set<string>; managedKeys: ManagedKeys[]; formatSources: FormatSources };

export type ConflictingConfigs = {
    changed: InitFileRow[];
    reviewed: Map<string, FileContents | undefined>;
    deleted: Array<{ path: string; tool: string; unreadablePrettier: boolean; dropsLineEndings: boolean }>;
    kept: InitFileRow[];
};

export type SettingsDraft = {
    template?: Template | undefined;
    base: string;
    level?: Level | undefined;
    configurations: string[];
    scopes: ScopeFolder[];
    prettierScripts: PrettierScripts;
    formatSources: FormatSources;
    trackedPaths: readonly string[];
    carried?: TomlTable | undefined;
};

export type InitPlanning = {
    detection: DetectionSummary;
    session: Session;
    generated: Generation;
    plan: InitPlan;
    settingsText: string;
    reviewed: Map<string, FileContents | undefined>;
    replaced: string[];
    pinPath: string | undefined;
};

export type DetectionSummary = {
    files: TrackedFile[];
    detected: ConfigurationEvidence[];
    scopes: ScopeFolder[];
    repositorySetup: RepositorySetup;
    ownedTools: string[];
    unownedTools: string[];
};

export type InitFileRow = z.infer<typeof initFileRowSchema>;

export type InitOptions = {
    template?: Template | undefined;
    level?: Level | undefined;
    configurations?: string[] | undefined;
};

export type PrettierOptions = z.infer<typeof prettierSettingsSchema>;

export type PrettierStyle = Omit<PrettierOptions, 'dropped'>;

export type PrettierScripts = ReadonlyMap<string, PrettierOptions>;

export type FormatSearch = { root: string; scopePath: string; scripts: PrettierScripts };

// `prettier` holds the Prettier sources of each scope, first the one whose settings init carries over.
export type FormatSources = {
    prettier: ReadonlyMap<string, ReadonlyArray<{ path: string; options: PrettierOptions }>>;
    ruff: { path: string; options: RuffOptions } | undefined;
};

export type RuffOptions = z.infer<typeof ruffOptionsSchema>;

export type WrittenTable = { scopePath: string; table: TomlTable; availableSettings: AvailableSettings };

// `writtenTable` is the table that a value sits in, among the `tables` of the settings file.
export type WrittenTables = { writtenTable: WrittenTable; tables: WrittenTable[]; settings: Settings };

export type Template = {
    file: string;
    text: string;
    table: TomlTable;
    configurations: string[];
    removed: string[];
    leftOut: LeftOutSetting[];
};

export type LeftOutSetting = z.infer<typeof leftOutSettingSchema>;

export type SettingsPlan = {
    root: string;
    draft: SettingsDraft;
    repository: Repository;
    conflictingConfigs: ConflictingConfig[];
    sessionOptions: Pick<SessionOptions, 'cache' | 'listing'>;
    startRunner: StartRunner | undefined;
};
