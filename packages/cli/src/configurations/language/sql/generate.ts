import { getTable } from '#cli/settings/tables.ts';
import { splitDisabledRules } from '#cli/configurations/rule-options.ts';
import { selectSqlFormat } from '#cli/configurations/language/sql/format.ts';
import { POSTGRES_PARSER_DIALECTS } from '#cli/config/configurations/shared.ts';
import type { ConfigBuilder, PlannedConfig } from '#cli/types/configurations/shared.ts';
import { SQLFLUFF_RULE_OPTIONS, SQLFLUFF_POSTGRES_RULE_OPTIONS } from '#cli/config/configurations/sql.ts';

function buildSqlfluffFile(planned: PlannedConfig): string {
    const format = selectSqlFormat(planned.session, planned.scope);
    const { dialect } = getTable(planned.scope.settings, 'sql');
    const { ignored, always, levelOff } = splitDisabledRules(planned);
    const off = [...new Set([...ignored, ...always, ...levelOff])];
    const sections = {
        sqlfluff: {
            dialect,
            templater: 'raw',
            sql_file_exts: planned.configuration.files.extensions.join(','),
            max_line_length: format.print_width,
            large_file_skip_byte_limit: 0,
            exclude_rules: off,
        },
        'sqlfluff:indentation': {
            indent_unit: format.indent_style === 'tab' ? 'tab' : 'space',
            tab_space_size: format.indent_width,
        },
    };
    const ruleOptions = [
        ...Object.entries(SQLFLUFF_RULE_OPTIONS),
        ...(POSTGRES_PARSER_DIALECTS.has(dialect) ? Object.entries(SQLFLUFF_POSTGRES_RULE_OPTIONS) : []),
    ];

    return [
        ...Object.entries(sections).map(
            ([name, section]) =>
                `[${name}]\n${Object.entries(section)
                    .filter(([, value]) => !Array.isArray(value) || value.length > 0)
                    .map(([key, value]) => `${key} = ${Array.isArray(value) ? value.join(', ') : String(value)}`)
                    .join('\n')}\n`,
        ),
        ...ruleOptions.map(
            ([rule, options]) =>
                `[sqlfluff:rules:${rule}]\n${Object.entries(options)
                    .map(([key, value]) => `${key} = ${value}`)
                    .join('\n')}\n`,
        ),
    ].join('\n');
}

export const SQL_CONFIG_BUILDERS: Readonly<Record<string, ConfigBuilder>> = {
    'sql/sqlfluff.cfg': buildSqlfluffFile,
};
