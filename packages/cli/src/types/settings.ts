import type { z } from 'zod';
import type { FileContents } from '#cli/types/system.ts';
import type { toolsSchema } from '#cli/schemas/settings/tools.ts';
import type { limitFields } from '#cli/schemas/settings/limits.ts';
import type { settingsSchema } from '#cli/schemas/settings/file.ts';
import type { Check, Configuration } from '#cli/types/manifests.ts';
import type { Repository, ScopeFolder } from '#cli/types/repository.ts';
import type { importRulesSchema } from '#cli/schemas/settings/tables.ts';
import type { KeyPath, TomlSyntax } from '#cli/types/parsers/formats.ts';
import type { LEVELS, SETTING_LANGUAGES } from '#cli/config/manifests.ts';
import type { tableValuesSchema } from '#cli/schemas/settings/configurations.ts';
import type { PATH_ROLES, SETTING_TYPES, REASON_DESCRIPTIONS } from '#cli/config/settings/fields.ts';
import type { IMPORT_EXTENSION_STYLES, NAMING_TABLE_CATEGORIES } from '#cli/config/settings/tables.ts';
import type { settingOriginSchema, removedConfigurationSchema } from '#cli/schemas/settings/fields.ts';

export type Level = (typeof LEVELS)[number];

export type ReasonRequirement = keyof typeof REASON_DESCRIPTIONS;

export type Setting = {
    name: string;
    type: (typeof SETTING_TYPES)[number];
    path_role?: (typeof PATH_ROLES)[number];
    default?: unknown;
    default_all?: unknown;
    language_defaults?: Record<string, unknown>;
    reason_for?: ReasonRequirement;
    reason_values?: boolean;
    reasoned?: boolean;
    description: string;
    languages?: readonly string[];
};

export type ImportExtensionStyle = (typeof IMPORT_EXTENSION_STYLES)[number];

export type ScopeConfigurations = { scopePath: string; configurations: Configuration[] };

export type DetectedScopes = { repository: Repository; scopes: ReadonlyArray<{ path: string }> };

export type SettingVariant = { setting: Setting; owners: string[] };

export type AcceptedSettingValues = {
    types: string[];
    choices: Array<{ value: unknown; description: string | undefined }>;
    alternatives: AcceptedSettingValues[];
};

export type SettingReference = {
    key: string;
    name: string;
    kind: 'value' | 'table' | 'record';
    required: boolean;
    description: string | undefined;
    default: unknown;
    reasoned: boolean;
    variantOf: string | undefined;
    rootOnly: boolean;
    scopeKeys: string[];
    accepted: AcceptedSettingValues;
    variants: SettingVariant[];
    children: SettingReference[];
};

export type SettingsFile = { text: string; table: TomlTable; previous: FileContents };

export type EditedSettings = { text: string; settings: Settings; changed: boolean };

export type RemovedConfiguration = z.infer<typeof removedConfigurationSchema>;

export type SelectedConfigurations = Pick<ParsedSettings, 'configurations' | 'removed_configurations'> & {
    scopes: Map<string, Pick<ParsedSettings, 'configurations' | 'removed_configurations'>>;
};

export type Scope = {
    path: string;
    origin: ScopeFolder['origin'];
    configurations: Configuration[];
    availableSettings: AvailableSettings;
    settings: ScopeSettings;
};

export type ScopeSettings = {
    configurations: string[];
    test_files: Settings['test_files'];
    valuesByKey: Record<string, unknown>;
    tables: TableValues;
    ignores: IgnoreRecord[];
};

export type InheritedSetting = {
    key: string;
    setting: Setting;
    value: unknown;
    reason?: string | undefined;
    origin: SettingOrigin;
    /**
    The written key that set the value, when it differs from `key`.
    */
    writtenAs?: string;
};

export type SettingOrigin = z.infer<typeof settingOriginSchema>;

export type InheritedValue = Pick<InheritedSetting, 'value' | 'origin' | 'writtenAs'> & {
    reason: string | undefined;
};

export type AvailableSettings = {
    settings: Map<string, Setting>;
    defaults: Map<string, SettingDefault>;
    errors: Array<{ key: string; message: string }>;
};

export type SettingMatch = { setting: Setting; language?: string; category?: string };

export type WrittenSetting = Pick<InheritedSetting, 'value' | 'reason'>;

export type WrittenScopeTable = { table: SettingsTable; scopePath: string; keyPath: KeyPath };

export type SettingDefault = { value: unknown; configuration: string };

export type SettingLocation = { keyPath: KeyPath; names: string[] };

export type PathVisitor = (path: string, location: SettingLocation, role: NonNullable<Setting['path_role']>) => string;

type SettingLanguage = (typeof SETTING_LANGUAGES)[number];

export type NamingCategory = (typeof NAMING_TABLE_CATEGORIES)[number];

export type TableValues = z.output<typeof tableValuesSchema>;

export type TableSettings<Name extends keyof TableValues> = NonNullable<TableValues[Name]>;

type StructureSettings = Defined<Required<NonNullable<ParsedSettings['structure']>>>;

export type Settings = Omit<
    ParsedSettings,
    'scope' | 'command_check' | 'tools' | 'structure' | 'hooks' | 'ci' | 'ignore'
> & {
    written: TomlTable;
    level: NonNullable<ParsedSettings['level']>;
    structure: StructureSettings;
    tools: ParsedTools;
    ignore: IgnoreRecord[];
    commandChecks: Record<string, CommandCheck>;
    hooks: Defined<Required<ParsedSettings['hooks']>>;
    ci?: ParsedSettings['ci'];
    scopes: Map<string, NonNullable<ParsedSettings['scope']>[number] & Pick<Settings, 'written'>>;
};

type CommandCheck = Check & {
    command: string[];
    files: NonNullable<Check['files']>;
};

export type SettingsTable = Settings | NonNullable<ReturnType<Settings['scopes']['get']>>;

export type ParsedSettings = z.output<typeof settingsSchema>;

export type WrittenSettings = z.input<typeof settingsSchema>;

export type IgnoreRecord = NonNullable<ParsedSettings['ignore']>[number];

export type IgnoreSelector = Pick<IgnoreRecord, 'check' | 'rule' | 'paths'>;

export type IgnoreRemoval = {
    deleted: number;
    changedIgnores: number;
    removedPaths: number;
    everywhere: IgnoreRecord[];
};

export type UnselectedIgnore = { index: number; check: string; configuration: string };

export type ParsedSettingValue = { type: 'list'; value: unknown[] } | { type: 'scalar'; value: unknown };

export type SettingsError = { keyPath: KeyPath; message: string };

export type WrittenKeyLookup = {
    availableSettings: AvailableSettings;
    settings: Settings;
    scopePath: string;
    offered: ReadonlySet<string>;
};

export type SettingsFailure = { errors: SettingsError[]; syntax: TomlSyntax };

export type TomlTable = Record<string, unknown>;

export type ImportRule = z.output<typeof importRulesSchema>[number];

export type TaploLayout = { width: number; indent: string };

export type ToolTableSchemas = {
    [Tool in keyof typeof toolsSchema.shape as `tools.${Tool}`]: (typeof toolsSchema.shape)[Tool];
};

type ParsedTools = z.output<typeof toolsSchema>;

type ReasonedValue<Value> = { value: Value; reason: string };

export type ReasonedFieldDefinition<Output = unknown> = z.GlobalMeta & {
    reason_for: ReasonRequirement;
    description: string;
    default: Readonly<z.util.NoUndefined<Output>>;
};

export type ReasonedFieldDefinitions = Readonly<Record<string, ReasonedFieldDefinition>>;

export type ReasonedFields<Schemas extends Record<string, z.ZodType>> = {
    [Name in keyof Schemas]: z.ZodDefault<
        z.ZodUnion<
            readonly [
                z.ZodType<z.output<Schemas[Name]>, z.input<Schemas[Name]>>,
                z.ZodType<z.output<Schemas[Name]>, ReasonedValue<z.input<Schemas[Name]>>>,
            ]
        >
    >;
};

export type LanguageLimitField = {
    [Field in keyof typeof limitFields]: z.ZodOptional<(typeof limitFields)[Field]>;
};

export type LanguageLimitSchemas = {
    [Language in SettingLanguage]: z.ZodOptional<z.ZodObject<LanguageLimitField>>;
};

export type Defined<Value> = { [Key in keyof Value]: Exclude<Value[Key], undefined> };
