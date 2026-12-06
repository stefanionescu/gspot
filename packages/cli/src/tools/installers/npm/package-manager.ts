import semver from 'semver';
import { runTool } from '#cli/tools/run.ts';
import { GspotError } from '#cli/system/errors.ts';
import type { SpawnResult } from '#cli/types/system.ts';
import { runInstallStep } from '#cli/tools/installers/steps.ts';
import { packageManagerSchema } from '#cli/schemas/repository.ts';
import { TRAILING_PERIOD } from '#cli/config/settings/validation.ts';
import { redactInstallOutput } from '#cli/tools/installers/credentials.ts';
import { VERSION_FLAG, MISE_INSTALL_URL } from '#cli/config/tools/programs.ts';
import type { Session, ToolInstall, ToolPackageManager } from '#cli/types/tools.ts';
import { CI_NODE, RELEASE_AGE_VERSIONS, PACKAGE_MANAGER_UPGRADES } from '#cli/config/tools/installers.ts';
import type { PackageManagerPin, PackageManagerCommand, ToolPackageManagerName } from '#cli/types/repository.ts';

/**
Format a failed version read of the tool package manager. Only a package manager that gspot cannot start from outside
the repository gets the ways to provide one. A Yarn project gets no pin advice: its tool project runs npm, and an npm
pin in its package.json replaces Yarn.
*/
function formatVersionFailure(result: SpawnResult, name: ToolPackageManagerName, pin: PackageManagerPin): string {
    if (result.end !== 'missing') {
        const exitStatus = result.signal === undefined ? `exit ${String(result.code)}` : `stopped by ${result.signal}`;
        return `Cannot determine the ${name} version for the tool project: ${name} ${VERSION_FLAG} failed (${exitStatus}).\n${redactInstallOutput(result, [])}`;
    }
    const fix =
        name === pin.name
            ? `Install ${name} there, or pin an exact ${name} version in the packageManager field of package.json for gspot to start through mise`
            : `Install ${name} there`;
    return `Cannot determine the ${name} version for the tool project: gspot cannot start ${name} from a PATH folder outside the repository. ${fix}, then run the command again.`;
}

/**
Start a pinned package manager through mise, and read the version that it prints. A failed run, or a version of another
major, stops the install.
*/
async function readVersionThroughMise(install: ToolInstall, packageManager: ToolPackageManager): Promise<string> {
    const directCommand = [packageManager.command.name, VERSION_FLAG];
    const versionCommand =
        packageManager.command.version === undefined
            ? directCommand
            : [
                  'mise',
                  'exec',
                  CI_NODE,
                  `${packageManager.command.name}@${packageManager.command.version}`,
                  '--',
                  ...directCommand,
              ];
    const version = await runInstallStep(install, versionCommand, { cwd: install.session.root });
    const requirement = `${String(semver.major(packageManager.version))}.x`;
    const found = version.stdout.trim();
    if (version.code === 0 && semver.satisfies(found, requirement, { includePrerelease: true })) return found;
    const required = `The tool project requires ${packageManager.name}@${requirement}`;
    if (version.end === 'missing')
        throw new GspotError(
            'tool',
            `${required}, which gspot starts through mise, and mise is not on PATH. Install mise (${MISE_INSTALL_URL}) first.`,
        );
    const result =
        version.code === 0
            ? `found ${found}`
            : `\`${packageManager.name} ${VERSION_FLAG}\` exited with ${String(version.code)}: ${version.stderr.trim().replace(TRAILING_PERIOD, '')}`;
    throw new GspotError('tool', `${required}, and ${result}. Install that package manager version first.`);
}

/**
Read the package manager of the tool project and its version. A session without npm tools has none. A pin gives the
version. Without a pin, the package manager prints it, and that version command joins `steps`, which the JSON output
reports as the commands that the install ran.
*/
export async function readToolPackageManager(
    session: Session,
    steps: Array<readonly string[]>,
): Promise<ToolPackageManager | undefined> {
    const { packageManager: pin, toolPackageManager: name } = session;
    if (pin === undefined || name === undefined) return undefined;
    const command: PackageManagerCommand = name === pin.name ? pin : { name };
    if (command.version !== undefined) return { name, version: command.version, command };
    const versionCommand = [name, VERSION_FLAG];
    steps.push(versionCommand);
    const result = await runTool(versionCommand, {
        cwd: session.toolsRoot,
        timeoutSeconds: session.settings.tool_timeout_seconds,
    });
    if (result.code !== 0) throw new GspotError('install', formatVersionFailure(result, name, pin));
    const parsed = packageManagerSchema.safeParse({ name, version: result.stdout.trim() });
    if (!parsed.success)
        throw new GspotError(
            'install',
            `Cannot read the ${name} version for the tool project. Check that ${name} --version prints a version.`,
            { cause: parsed.error },
        );
    return { ...parsed.data, name, command };
}

/**
Verify the package manager version before install changes any tool project file. An unpinned package manager printed
its version when the install read it, so only a pinned one runs again.
*/
export async function assertPackageManagerVersion(install: ToolInstall): Promise<void> {
    const { toolPackageManager } = install;
    if (toolPackageManager === undefined) return;
    const hasPin = toolPackageManager.command.version !== undefined;
    const found = hasPin ? await readVersionThroughMise(install, toolPackageManager) : toolPackageManager.version;
    const minimum = RELEASE_AGE_VERSIONS[toolPackageManager.name];
    if (!semver.lt(found, minimum)) return;
    const fix = hasPin
        ? `Change the ${toolPackageManager.name} version that package.json pins.`
        : `Run ${PACKAGE_MANAGER_UPGRADES[toolPackageManager.name]}.`;
    throw new GspotError(
        'install',
        `gspot needs ${toolPackageManager.name} ${minimum} or later, which holds back new releases for dependencies.min_release_age_days. Found ${found}. ${fix}`,
    );
}
