import { stringify } from '@decimalturn/toml-patch';
import { selectFormat } from '#cli/settings/tables.ts';
import { TOML_FILES } from '#cli/config/settings/file.ts';
import { CONFIG_TOML_FORMAT } from '#cli/config/parsers/formats.ts';
import type { ConfigBuilder } from '#cli/types/configurations/shared.ts';
import { TAPLO_FORMATTING } from '#cli/config/configurations/language.ts';

export const TOML_CONFIG_BUILDERS: Readonly<Record<string, ConfigBuilder>> = {
    'toml/taplo.toml': (planned) => {
        const format = selectFormat(planned.scope.settings.tables.format, TOML_FILES, planned.scope.path);
        return stringify(
            {
                schema: { enabled: false },
                formatting: {
                    indent_string: format.indent_style === 'tab' ? '\t' : ' '.repeat(format.indent_width),
                    ...TAPLO_FORMATTING,
                },
            },
            CONFIG_TOML_FORMAT,
        );
    },
};
