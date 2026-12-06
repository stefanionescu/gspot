import { stringify } from 'yaml';
import { getTable } from '#cli/settings/tables.ts';
import { splitDisabledRules } from '#cli/configurations/rule-options.ts';
import type { ConfigBuilder, PlannedConfig } from '#cli/types/configurations/shared.ts';
import { TRIVY_SKIPPED_FOLDERS, HADOLINT_FAILURE_THRESHOLD } from '#cli/config/configurations/docker.ts';

function buildHadolintFile(planned: PlannedConfig): string {
    const { ignored, always, levelOff } = splitDisabledRules(planned);
    const off = [...new Set([...ignored, ...always, ...levelOff])];
    const registries = getTable(planned.scope.settings, 'docker').allowed_registries;
    const document = {
        'failure-threshold': HADOLINT_FAILURE_THRESHOLD,
        ...(off.length > 0 && { ignored: off }),
        ...(registries.length > 0 && { trustedRegistries: registries }),
    };
    return stringify(document);
}

export const DOCKER_CONFIG_BUILDERS: Readonly<Record<string, ConfigBuilder>> = {
    'docker/trivy.yml': (planned) => {
        return stringify({
            timeout: `${String(planned.session.settings.tool_timeout_seconds)}s`,
            severity: getTable(planned.scope.settings, 'docker').severity,
            scan: { 'skip-dirs': TRIVY_SKIPPED_FOLDERS },
        });
    },
    'docker/hadolint.yml': buildHadolintFile,
};
