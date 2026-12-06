import { getRequired } from '#cli/system/maps.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { selectScopePath } from '#cli/repository/scopes.ts';
import type { Configuration } from '#cli/types/manifests.ts';
import { buildFileMatcher } from '#cli/repository/files/selection.ts';
import { detectConfigurations } from '#cli/repository/detection/configurations.ts';

import {
    expandSuggestions,
    listAlwaysSelected,
    selectConfigurations,
    assertConfigurationsExist,
} from '#cli/manifests/select.ts';
import type {
    ScopeFolder,
    ConfigurationOrigin,
    ConfigurationChoices,
    ConfigurationRequest,
    ConfigurationEvidence,
    ConfigurationSelection,
    ProposedConfigurations,
} from '#cli/types/repository.ts';

function selectRootConfigurations(
    request: ConfigurationRequest,
    detected: ConfigurationEvidence[],
    rootDetected: ReadonlySet<string>,
): string[] {
    const named = request.options.configurations;
    if (named !== undefined) return [...new Set(named)];
    const hasScopes = request.repository.scopeFolders.length > 1;
    const detectedConfigurations = detected
        .map((evidence) => evidence.configuration)
        .filter(
            ({ name, group }) => !hasScopes || group === 'general' || group === 'language' || rootDetected.has(name),
        )
        .map(({ name }) => name);
    return [...new Set([...(request.options.template?.configurations ?? []), ...detectedConfigurations])].filter(
        (name) => request.options.template?.removed.includes(name) !== true,
    );
}

function selectScopeConfigurations(
    request: ConfigurationRequest,
    evidence: ConfigurationEvidence[],
    rootNames: string[],
): string[] {
    const atRoot = new Set(rootNames);
    return evidence
        .map((found) => found.configuration)
        .filter(
            ({ name, group, always_selected }) =>
                group !== 'general' &&
                !always_selected &&
                (!atRoot.has(name) || group !== 'language') &&
                request.options.template?.removed.includes(name) !== true,
        )
        .map(({ name }) => name);
}

function hasSourceOutsideScopes(
    request: ConfigurationRequest,
    configuration: Configuration,
    scopeFolders: ScopeFolder[],
): boolean {
    const isConfigurationFile = buildFileMatcher(configuration.files);
    return request.repository.files.some(
        (file) =>
            file.kind === 'source' &&
            scopeFolders.every(
                (scope) =>
                    scope.path === '' ||
                    !(scope.path === '' || file.path === scope.path || file.path.startsWith(`${scope.path}/`)),
            ) &&
            isConfigurationFile(file),
    );
}

function getConfigurationOrigin(name: string, sources: ConfigurationChoices): ConfigurationOrigin {
    if (sources.named.has(name)) return 'named';
    if (sources.template.has(name)) return 'template';
    if (sources.detected.has(name)) return 'detected';
    return sources.written.has(name) ? 'suggested' : 'required';
}

export function selectProposedConfigurations(request: ConfigurationRequest): ProposedConfigurations {
    const { repository, options } = request;
    assertConfigurationsExist(options.configurations ?? []);
    const scopes = repository.scopeFolders;
    const hasScopes = scopes.length > 1;
    const detected = detectConfigurations(repository);
    const detectedNames = new Set(detected.map((evidence) => evidence.configuration.name));
    // A scope reads only the files it owns, so a project in a nested scope is no evidence for the scope above it.
    const scopeEvidence = new Map(
        scopes.map(({ path }) => [
            path,
            detectConfigurations(
                {
                    ...repository,
                    files: repository.files.filter((file) => selectScopePath(file.path, scopes) === path),
                    dependencyFiles: repository.dependencyFiles.filter(
                        (file) => selectScopePath(file.path, scopes) === path,
                    ),
                },
                path,
            ),
        ]),
    );
    const rootDetected = new Set(selectScopeConfigurations(request, getRequired(scopeEvidence, '', 'scope'), []));
    const proposedRoot = selectRootConfigurations(request, detected, rootDetected);
    const scopeConfigurations = new Map<string, string[]>();
    const heldAtRoot = proposedRoot.filter((name) => {
        const configuration = getRequired(readConfigurations(), name, 'configuration');
        return (
            configuration.group === 'general' ||
            !hasScopes ||
            rootDetected.has(name) ||
            hasSourceOutsideScopes(request, configuration, scopes)
        );
    });
    for (const [scopePath, evidence] of scopeEvidence)
        if (scopePath !== '')
            scopeConfigurations.set(scopePath, selectScopeConfigurations(request, evidence, heldAtRoot));
    const inScopes = new Set(scopeConfigurations.values().toArray().flat());
    const named = new Set(options.configurations);
    const template = new Set(options.template?.configurations);
    const automatic = new Set(listAlwaysSelected());
    const rootNames = expandSuggestions([...proposedRoot, ...inScopes], detectedNames).filter(
        (name) =>
            (!inScopes.has(name) || heldAtRoot.includes(name)) &&
            (!automatic.has(name) || named.has(name) || template.has(name)),
    );
    const sources = { named, template, detected: detectedNames, written: new Set([...rootNames, ...inScopes]) };
    const origins = new Map(
        selectConfigurations([...rootNames, ...proposedRoot, ...inScopes, ...automatic]).map(
            ({ name, always_selected }) => [
                name,
                always_selected && !named.has(name) && !template.has(name)
                    ? ('always' as const)
                    : getConfigurationOrigin(name, sources),
            ],
        ),
    );
    return { scopes, rootNames, scopeConfigurations, scopeEvidence, detected, origins };
}

/**
List the configurations that the files suggest and that no scope selects or removes. Each one carries the evidence
of the scope that it belongs to. A configuration that the root holds for a file inside a scope folder keeps the
evidence of the whole repository.
*/
export function listDetectedAdditions(
    session: ConfigurationSelection,
): Array<{ scopePath: string; configurations: string[]; evidence: ConfigurationEvidence[] }> {
    const proposed = selectProposedConfigurations({ repository: session.repository, options: {} });
    return [
        { scopePath: '', names: proposed.rootNames },
        ...[...proposed.scopeConfigurations].map(([scopePath, names]) => ({ scopePath, names })),
    ].flatMap(({ scopePath, names }) => {
        const selected = session.scopes.find((each) => each.path === scopePath)?.configurations ?? [];
        const removed = new Set([
            ...Object.keys(session.settings.removed_configurations),
            ...[...session.settings.scopes]
                .filter(
                    ([ancestor]) => ancestor === '' || scopePath === ancestor || scopePath.startsWith(`${ancestor}/`),
                )
                .flatMap(([, table]) => Object.keys(table.removed_configurations)),
        ]);
        const configurations = names.filter(
            (name) => !removed.has(name) && selected.every((configuration) => configuration.name !== name),
        );
        if (configurations.length === 0) return [];
        const own = getRequired(proposed.scopeEvidence, scopePath, 'scope');
        const evidence = proposed.detected
            .filter((match) => configurations.includes(match.configuration.name))
            .map((match) => own.find((found) => found.configuration.name === match.configuration.name) ?? match);
        return [{ scopePath, configurations, evidence }];
    });
}
