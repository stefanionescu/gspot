import { findValueAt } from '#cli/system/tables.ts';
import { RULE_TABLES } from '#cli/config/settings/tables.ts';
import { listRuleSettings, formatRuleSettingRefusal } from '#cli/settings/rules.ts';
import type { Settings, SettingsError, WrittenScopeTable } from '#cli/types/settings.ts';

function listRuleTables({ table, path }: WrittenScopeTable) {
    const eslint = table.tools?.eslint;
    const overrides = eslint !== undefined && 'override' in eslint ? eslint.override : [];
    return [
        ...Object.entries(RULE_TABLES).map(([tool, { check }]) => ({
            check,
            rules: findValueAt(table.tools, [tool, 'rules']),
            path: [...path, 'tools', tool, 'rules'],
        })),
        ...overrides.map((override, index) => ({
            check: RULE_TABLES.eslint.check,
            rules: override.rules,
            path: [...path, 'tools', 'eslint', 'override', index, 'rules'],
        })),
    ];
}

export function validateSettingRules(settings: Settings): SettingsError[] {
    return [
        { table: settings, scopePath: '', path: [] },
        ...[...settings.scopes].map(
            ([scopePath, table], index) => ({ table, scopePath, path: ['scope', index] }) satisfies WrittenScopeTable,
        ),
    ]
        .flatMap((written) => listRuleTables(written))
        .flatMap(({ check, rules, path }) => {
            if (typeof rules !== 'object' || rules === null || Array.isArray(rules) || rules instanceof Date) return [];
            return Object.keys(rules).flatMap((rule) => {
                const owners = listRuleSettings(check, rule);
                if (owners.length === 0) return [];
                return [{ path: [...path, rule], message: formatRuleSettingRefusal(rule, owners) }];
            });
        });
}
