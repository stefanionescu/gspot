import { CONFIG_TOML_FORMAT } from '#cli/config/parsers/formats.ts';
import { stringify as stringifyToml } from '@decimalturn/toml-patch';
import type { ConfigBuilder, PlannedConfig } from '#cli/types/configurations/shared.ts';
import { OSV_SCANNER_CHECK, OSV_SCANNER_NOTES } from '#cli/config/configurations/dependencies.ts';

function buildOsvScannerFile(planned: PlannedConfig): string {
    const ignores = planned.scope.settings.ignores
        .filter((ignore) => ignore.check === OSV_SCANNER_CHECK || ignore.check === undefined)
        .filter((ignore) => ignore.rule !== undefined && ignore.paths === undefined);
    const vulnerabilities = ignores.map((ignore) => ({
        id: ignore.rule,
        reason: ignore.reason,
    }));
    return [
        ...OSV_SCANNER_NOTES,
        stringifyToml(ignores.length === 0 ? {} : { IgnoredVulns: vulnerabilities }, CONFIG_TOML_FORMAT),
    ].join('\n');
}

export const DEPENDENCIES_CONFIG_BUILDERS: Readonly<Record<string, ConfigBuilder>> = {
    'dependencies/osv-scanner.toml': buildOsvScannerFile,
};
