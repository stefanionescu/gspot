import { LIMIT_SETTING_RULES } from '#cli/manifests/limits.ts';
import { SETTING_RULES } from '#cli/config/settings/validation.ts';

/**
List the settings that gspot writes the options of a rule from. A rule can have more than one, such as
`gspot/no-trivial-files`, whose options come from a structure setting and a limit.
*/
export function listRuleSettings(checkId: string, rule: string): string[] {
    return [SETTING_RULES, LIMIT_SETTING_RULES].flatMap((owners) => {
        const owned = owners[checkId];
        const setting = owned !== undefined && Object.hasOwn(owned, rule) ? owned[rule] : undefined;
        return setting === undefined ? [] : [setting];
    });
}

export function formatRuleSettingRefusal(rule: string, settings: readonly string[]): string {
    const change = settings.length === 1 ? 'that setting' : 'those settings';
    const settingNames = new Intl.ListFormat('en', { type: 'conjunction' }).format(settings);
    const commands = new Intl.ListFormat('en', { type: 'disjunction' }).format(
        settings.map((setting) => `gspot set ${setting} <value>`),
    );
    return `gspot writes the options of ${rule} from ${settingNames}. Change ${change} instead: ${commands}, with --reason when you raise it.`;
}
