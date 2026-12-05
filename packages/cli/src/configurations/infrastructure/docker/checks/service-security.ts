import type { Session } from '#cli/types/tools.ts';
import { isMap, isSeq, isScalar, type YAMLMap } from 'yaml';
import { readTrackedText } from '#cli/system/files/reads.ts';
import { parseYamlPositions } from '#cli/parsers/formats/yaml.ts';
import type { ComposeMatch } from '#cli/types/configurations/infrastructure.ts';
import type { CheckCode, PlannedCheck, CheckFinding } from '#cli/types/engine.ts';

import {
    DOCKER_SOCKET,
    UNCONFINED_OPTION,
    SERVICE_SECURITY_RULES,
    SERVICE_SECURITY_MESSAGES,
    SERVICE_SECURITY_EXPLANATIONS,
} from '#cli/config/configurations/docker.ts';

function listVolumeMatches(volumes: unknown): ComposeMatch[] {
    if (!isSeq(volumes)) return [];
    return volumes.items.flatMap((volume) => {
        const source = isMap(volume) ? volume.get('source', true) : volume;
        return isScalar(source) && DOCKER_SOCKET.test(String(source.value))
            ? [{ kind: 'dockerSocket' as const, node: source }]
            : [];
    });
}

function listServiceMatches(service: YAMLMap): ComposeMatch[] {
    const privileged = service.get('privileged', true);
    const options = service.get('security_opt', true);
    return [
        ...(isScalar(privileged) && privileged.value === true
            ? [{ kind: 'privileged' as const, node: privileged }]
            : []),
        ...listVolumeMatches(service.get('volumes', true)),
        ...(isSeq(options)
            ? options.items.flatMap((option) =>
                  isScalar(option) && UNCONFINED_OPTION.test(String(option.value))
                      ? [{ kind: 'unconfined' as const, node: option }]
                      : [],
              )
            : []),
    ];
}

/**
Report each Compose service that runs privileged, mounts the Docker socket, or turns off a confinement profile. A file
that does not parse gets no finding here, and docker/compose reports it.
*/
function checkServiceSecurity(session: Session, planned: PlannedCheck): CheckFinding[] {
    return planned.files.flatMap(({ path }) => {
        const { documents, findPosition } = parseYamlPositions(readTrackedText(session.cache, path));
        const document = documents.length === 1 ? documents[0] : undefined;
        const services = document?.errors.length === 0 ? document.get('services', true) : undefined;
        if (!isMap(services)) return [];
        return services.items
            .flatMap(({ value }) => (isMap(value) ? listServiceMatches(value) : []))
            .map(({ kind, node }) => ({
                file: path,
                line: findPosition(node.range?.[0]).line,
                rule: SERVICE_SECURITY_RULES[kind],
                message: SERVICE_SECURITY_MESSAGES[kind],
            }));
    });
}

export const DOCKER_SERVICE_SECURITY_CHECKS: Readonly<Record<string, CheckCode>> = {
    'docker/service-security': { check: checkServiceSecurity, explanations: SERVICE_SECURITY_EXPLANATIONS },
};
