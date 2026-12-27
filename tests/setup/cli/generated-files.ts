import { posix } from 'node:path';
import type { Session } from '#cli/types/tools.ts';
import { openSession } from '#cli/engine/session.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { ROOT_LABEL } from '#tests/config/setup/programs.ts';
import { buildConfigs } from '#cli/generation/configs/build.ts';
import { buildGeneratedFiles } from '#cli/generation/generate.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import type { GeneratedFilesReport } from '#cli/types/generation.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { getConfigName, getConfigTarget } from '#cli/manifests/configs.ts';
import { listRuleFiles, readConfigurations } from '#cli/manifests/read.ts';

export async function writeSandboxFiles(root: string): Promise<GeneratedFilesReport> {
    using session = await openSession(root);
    const fileSystem = openFileSystem(session.root);
    return await writeEveryGeneratedFile(session, fileSystem);
}

export function getSandboxConfigPath(session: Session, tool: string, scopePath = ''): string {
    const declaration = session.scopes
        .find((scope) => scope.path === scopePath)
        ?.configurations.flatMap((configuration) => configuration.configs)
        .find((config) => getConfigName(config.file) === tool);
    if (declaration === undefined)
        throw new Error(`The sandbox generates no ${tool} file for ${scopePath || ROOT_LABEL}.`);
    return getConfigTarget(scopePath, declaration, buildConfigs(session));
}

export function getManifestTarget(configuration: string, file: string): string {
    const target = readConfigurations()
        .get(configuration)
        ?.configs.find((config) => config.file === file)?.path;
    if (target === undefined) throw new Error(`The ${configuration} configuration ships no ${file}.`);
    return target;
}

export function getRuleFilePath(configuration: string, file: string): string {
    const shipped = readConfigurations().get(configuration);
    const rule = shipped === undefined ? undefined : listRuleFiles(shipped).find(({ path }) => path === file);
    if (rule === undefined) throw new Error(`The ${configuration} configuration ships no rule file ${file}.`);
    return posix.join(GSPOT_PATHS.rules, rule.path);
}

export async function readGeneratedFile(
    settings: string,
    path: string,
    files: Record<string, string>,
): Promise<string> {
    await using sandbox = await createGitSandbox({ ...files, 'gspot.toml': settings });

    using session = await openSession(sandbox.path);
    const output = buildGeneratedFiles(session);
    const file = output.files.find((each) => each.path === path);
    if (file === undefined) throw new Error(`The sandbox generates no ${path}.`);
    return file.content;
}
