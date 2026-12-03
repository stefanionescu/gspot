import type { CliReference } from '@gspothq/cli/reference';

export type SettingReference = CliReference['settings'][number];
export type SettingVariant = SettingReference['variants'][number];
export type AcceptedSettingValues = SettingReference['accepted'];

export type Suppression = CliReference['suppressions'][number]['form'];

export type SetupReference = CliReference['setup'][number];

export type YamlScalar = string | number | boolean;
export type YamlCollection = readonly YamlValue[] | { readonly [key: string]: YamlValue };
export type YamlValue = YamlScalar | YamlCollection;
