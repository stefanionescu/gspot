import { readFileSync } from 'node:fs';
import { remember } from '#cli/system/cache.ts';
import { join, dirname } from 'node:path/posix';
import { GspotError } from '#cli/system/errors.ts';
import type { Session } from '#cli/types/tools.ts';
import type { Config } from '#cli/types/manifests.ts';
import { getConfigTarget } from '#cli/manifests/configs.ts';
import type { ConfigGeneration } from '#cli/types/engine.ts';
import { packageFolder } from '#cli/system/package/assets.ts';
import { CONFIG_BUILDERS } from '#cli/configurations/registry.ts';
import { formatHeader } from '#cli/generation/builders/header.ts';
import { requireModule } from '#cli/system/package/typescript.ts';
import { sep, relative, join as joinSystemPath } from 'node:path';
import { listOwnedConfigs } from '#cli/generation/configs/owned.ts';
import { buildIgnoreSections } from '#cli/generation/configs/ignores.ts';
import { TS_EXTENSION, CONFIG_SCOPES_FOLDER } from '#cli/config/generation/files.ts';
import type { ConfigBuilder, PlannedConfig } from '#cli/types/configurations/shared.ts';
import type { BuiltConfig, OwnedConfig, OwnedSourceFile, ConfigBuildState } from '#cli/types/generation.ts';
import { listPointerPaths, buildPointerFiles, isPointerInherited } from '#cli/generation/configs/pointers.ts';

const CONFIGS = Symbol('config files');

function replaceReferences(
    content: string,
    config: Config,
    targetPath: string,
    targets: ReadonlyMap<string, string> | undefined,
): string {
    let text = content;
    for (const reference of config.references) {
        const mapped = targets?.get(join(dirname(config.path), reference));
        if (mapped !== undefined)
            text = text.replaceAll(`'${reference}'`, () => {
                const relativePath = relative(dirname(targetPath), mapped);
                return `'${sep === '/' ? relativePath : relativePath.split(sep).join('/')}'`;
            });
    }
    return text;
}

function addConfigFailures(generated: ConfigBuildState, owners: OwnedSourceFile[], error: GspotError): void {
    for (const { owner, config } of owners) {
        const scopePath = owner.scope.path;
        const failures = generated.failures.get(scopePath) ?? new Map<string, Error>();
        failures.set(config.path, error);
        generated.failures.set(scopePath, failures);
    }
}

function buildOwnedConfigs(
    owned: OwnedSourceFile,
    ownedFiles: OwnedSourceFile[],
    generated: ConfigBuildState,
): BuiltConfig[] {
    try {
        return [{ ...owned, ...buildConfigFile(owned, owned.config.path, generated) }];
    } catch (error) {
        if (!(error instanceof GspotError)) throw error;
        addConfigFailures(generated, owned.config.per_scope ? [owned] : ownedFiles, error);
        return [];
    }
}

function listToolConfigs(ownedFiles: OwnedSourceFile[], generated: ConfigBuildState): BuiltConfig[][] {
    const owners = ownedFiles[0]?.config.per_scope === true ? ownedFiles : ownedFiles.slice(0, 1);
    const built = owners.flatMap((each) => buildOwnedConfigs(each, ownedFiles, generated));
    return Map.groupBy(built, ({ file }) => file.content)
        .values()
        .toArray()
        .toSorted(
            (left, right) =>
                Number(right.some(({ owner }) => owner.scope.path === '')) -
                    Number(left.some(({ owner }) => owner.scope.path === '')) || right.length - left.length,
        );
}

function addToolConfig(target: string, group: BuiltConfig[], index: number, generated: ConfigBuildState): void {
    const [first] = group as [BuiltConfig, ...BuiltConfig[]];
    const { config } = first;
    const written =
        index === 0
            ? target
            : join(
                  target.slice(0, target.length - config.file.length),
                  CONFIG_SCOPES_FOLDER,
                  first.owner.scope.path,
                  config.file,
              );
    const { file, companions } = written === target ? first : buildConfigFile(first, written, generated);
    for (const written of [file, ...companions]) generated.files.set(written.path, written);
    for (const { owner } of group) {
        const scopePath = owner.scope.path;
        const paths = generated.targets.get(scopePath) ?? new Map<string, string>();
        paths.set(target, written);
        generated.targets.set(scopePath, paths);
    }
}

function addSourceFiles(configs: OwnedConfig[], generated: ConfigBuildState): void {
    const sourced = configs.filter((each): each is OwnedSourceFile => each.config.source !== undefined);
    const sources = Map.groupBy(sourced, ({ config }) => config.path);
    for (const [target, ownedFiles] of sources) {
        const groups = listToolConfigs(ownedFiles, generated);
        for (const [index, group] of groups.entries()) addToolConfig(target, group, index, generated);
    }
}

function listTargetPointers(configs: OwnedConfig[], selected: OwnedConfig): Set<string> {
    return new Set(
        configs
            .filter(
                (each) =>
                    each.owner.scope.path === selected.owner.scope.path &&
                    each.config.source === undefined &&
                    each.config.path === selected.config.path,
            )
            .flatMap((each) => listPointerPaths(each.owner, each.config)),
    );
}

function listPointerTargets(
    selected: OwnedConfig,
    configs: OwnedConfig[],
    generated: ConfigBuildState,
): Map<string, string> {
    const { config } = selected;
    const owners =
        config.pointer?.overrides === true
            ? configs.filter(
                  (each) =>
                      each.config.path === config.path &&
                      generated.failures.get(each.owner.scope.path)?.has(config.path) !== true,
              )
            : [selected];
    return new Map(
        owners.map((each) => [each.owner.scope.path, getConfigTarget(each.owner.scope.path, each.config, generated)]),
    );
}

function addPointerFiles(selected: OwnedConfig, configs: OwnedConfig[], generated: ConfigBuildState): void {
    const { config, owner } = selected;
    if (isPointerInherited(selected, generated)) return;
    const targetPointers = listTargetPointers(configs, selected);
    const pointers = buildPointerFiles(owner, config, listPointerTargets(selected, configs, generated));
    for (const pointer of pointers) {
        if (config.source === undefined || config.pointer?.folders !== undefined || !targetPointers.has(pointer.path))
            generated.files.set(pointer.path, pointer);
    }
}

function buildScopeConfigs(session: Session): ConfigGeneration {
    const configs = listOwnedConfigs(session);
    const state: ConfigBuildState = { targets: new Map(), files: new Map(), failures: new Map(), ignoreSections: [] };
    // A tool that inherits its parent config reads no ignores, and the ignores leave out the pointers it does not need.
    addSourceFiles(
        configs.filter(({ config }) => config.pointer?.inherit === true),
        state,
    );
    state.ignoreSections = buildIgnoreSections(session, state);
    addSourceFiles(
        configs.filter(({ config }) => config.pointer?.inherit !== true),
        state,
    );
    for (const config of configs)
        if (state.failures.get(config.owner.scope.path)?.has(config.config.path) !== true)
            addPointerFiles(config, configs, state);
    return { files: state.files.values().toArray(), targets: state.targets, failures: state.failures };
}

function buildConfigFile(
    owned: OwnedSourceFile,
    targetPath: string,
    generated: Pick<ConfigBuildState, 'targets' | 'ignoreSections'>,
): Pick<BuiltConfig, 'file' | 'companions'> {
    const { config, owner } = owned;
    const planned: PlannedConfig = {
        ...owner,
        config,
        targetPath,
        ignoreSections: generated.ignoreSections,
        level: owner.session.settings.level,
    };
    const builder = CONFIG_BUILDERS[`${planned.configuration.name}/${config.file}`];
    let built: ReturnType<ConfigBuilder>;
    if (builder === undefined) {
        const source = config.source;
        const shipped = readFileSync(
            joinSystemPath(packageFolder, `${planned.configuration.folder}/${source}`),
            'utf8',
        );
        const ts = source.endsWith(TS_EXTENSION) ? requireModule('typescript') : undefined;
        built =
            ts === undefined
                ? shipped
                : ts.transpileModule(shipped, {
                      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
                  }).outputText;
    } else built = builder(planned);
    const { content, companions } = typeof built === 'string' ? { content: built, companions: [] } : built;
    const source = replaceReferences(content, config, targetPath, generated.targets.get(planned.scope.path));
    return {
        file: { path: targetPath, content: `${formatHeader(targetPath)}${source.trimEnd()}\n` },
        companions: companions.map((companion) => ({
            path: companion.path,
            content: `${formatHeader(companion.path)}${companion.content.trimEnd()}\n`,
        })),
    };
}

/**
Reuse the built configs while the session keeps its run cache and its reading of the repository.
*/
export function buildConfigs(session: Session): ConfigGeneration {
    const repositorySession =
        session.root === session.repository.root ? session : { ...session, root: session.repository.root };
    return remember(session.cache, CONFIGS, session.repository, () => buildScopeConfigs(repositorySession));
}
