import type { Substitutions } from '#cli/types/engine.ts';
import type { RunCache, TextEdit } from '#cli/types/system.ts';
import type { Session, GeneratedFile } from '#cli/types/tools.ts';
import type { ParsedTsconfig } from '#cli/types/parsers/projects.ts';
import type { SqlStatement, SqlNodeFields } from '#cli/types/parsers/sql.ts';
import type { Check, ConfigFile, Configuration } from '#cli/types/manifests.ts';
import type { IGNORE_SYNTAXES, IGNORE_SECTION_TITLES } from '#cli/config/configurations/shared.ts';
import type { Level, Scope, TomlTable, DetectedScopes, ScopeConfigurations } from '#cli/types/settings.ts';

export type ConfigOwner = { session: Session; scope: Scope; configuration: Configuration };

export type PlannedConfig = ConfigOwner & {
    ignoreSections: IgnoreSection[];
    targetPath: string;
    level: Level;
    config: SourcedConfig;
};

export type ConfigText = { content: string; companions: GeneratedFile[] };

export type GeneratorRun = {
    substitutions: Substitutions;
    commandText: string;
    declaration: string[];
    patterns: string[];
    named: string[];
    targets: GeneratorOutput[];
    selected: string[];
};

export type TypeScriptReferenceCopy = {
    root: string;
    copyRoot: string;
    cache: RunCache;
    projects: Map<string, ParsedTsconfig>;
};

export type RuleOptionsRun = {
    configured: string[];
    running: ReadonlySet<string>;
    allLevelRules: ReadonlySet<string>;
    level: Level;
};

export type ConfigBuilder = (planned: PlannedConfig) => string | ConfigText;

export type DetectedTableBuilder = (
    selection: ScopeConfigurations,
    detected: DetectedScopes,
    cache: RunCache,
) => TomlTable;

export type IgnoreSection = { key: keyof typeof IGNORE_SECTION_TITLES | 'settings'; title: string; patterns: string[] };

export type IgnoreSyntax = keyof typeof IGNORE_SYNTAXES;

export type SourcedConfig = Extract<ConfigFile, { source: string }>;

export type GeneratorOutput = NonNullable<Check['generator_outputs']>[number];

export type SqlStatementVisitors<Result, Arguments extends unknown[] = []> = {
    [Kind in keyof SqlNodeFields]?: (statement: SqlStatement<Kind>, ...visitorArguments: Arguments) => Result;
};

// A change that a fix of SQL text makes: the rule it serves, its message, the range of the text that it replaces, and
// the text that it writes there.
export type LayoutEdit = TextEdit & { rule: string; message: string };
