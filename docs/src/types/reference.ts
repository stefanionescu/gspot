import type { CLI_REFERENCE } from '@gspothq/cli/reference';

export type CliReference = typeof CLI_REFERENCE;
export type CommandReference = CliReference['commands'][number];

export type SettingReference = CliReference['settings'][number];
export type SettingVariant = SettingReference['variants'][number];
export type AcceptedSettingValues = SettingReference['accepted'];

export type Suppression = CliReference['suppressions'][number]['form'];

export type CheckNeed = CliReference['checks'][number]['needs'][number];

export type JsonField = CliReference['jsonFields'][string][number];
export type JsonTable = {
    label: string;
    rows: Array<{ name: string; description: string; optional: boolean; href: string | undefined }>;
};
export type SectionLinks = Readonly<Record<string, string>>;
