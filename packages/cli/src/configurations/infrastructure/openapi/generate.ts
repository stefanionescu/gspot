import { stringify } from 'yaml';
import { posix } from 'node:path';
import { selectScopePath } from '#cli/repository/scopes.ts';
import { buildFilenameMatcher } from '#cli/system/patterns.ts';
import { OPENAPI_CONFIGURATION } from '#cli/config/settings/detected.ts';
import { splitDisabledRules } from '#cli/configurations/rule-options.ts';
import type { TomlTable, DetectedScopes, ScopeConfigurations } from '#cli/types/settings.ts';
import type { ConfigBuilder, PlannedConfig, DetectedTableBuilder } from '#cli/types/configurations/shared.ts';

import {
    OWASP_RULESET,
    OWASP_CREDENTIAL_RULES,
    OWASP_AUTHENTICATION_GROUP,
} from '#cli/config/configurations/infrastructure.ts';

function buildSpectralFile(planned: PlannedConfig): string {
    const { ignored, always, levelOff } = splitDisabledRules(planned);
    const off = [...new Set([...ignored, ...always, ...levelOff])];

    return stringify({
        extends: ['spectral:oas', [OWASP_RULESET, 'off']],
        rules: {
            ...Object.fromEntries(OWASP_CREDENTIAL_RULES.map((name) => [`${OWASP_AUTHENTICATION_GROUP}${name}`, true])),
            ...Object.fromEntries(off.map((name) => [name, 'off'])),
        },
    });
}

function buildOpenApiTable(selection: ScopeConfigurations, { repository, scopes }: DetectedScopes): TomlTable {
    const openapi = selection.configurations.find((configuration) => configuration.name === OPENAPI_CONFIGURATION);
    if (openapi === undefined) return {};
    const isDocument = buildFilenameMatcher(openapi.detect.filenames);
    const document = repository.files
        .filter((file) => selectScopePath(file.path, scopes) === selection.scopePath)
        .find((file) => isDocument(file.path))?.path;
    return document === undefined ? {} : { openapi: { document: posix.relative(selection.scopePath, document) } };
}

export const OPENAPI_CONFIG_BUILDERS: Readonly<Record<string, ConfigBuilder>> = {
    'openapi/spectral.yml': buildSpectralFile,
};

export const OPENAPI_TABLE_BUILDERS: Readonly<Record<string, DetectedTableBuilder>> = {
    [OPENAPI_CONFIGURATION]: buildOpenApiTable,
};
