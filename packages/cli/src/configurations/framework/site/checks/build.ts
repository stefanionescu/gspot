import { remember } from '#cli/system/cache.ts';
import { sep, join, relative } from 'node:path';
import { CheckStop } from '#cli/system/errors.ts';
import { getTable } from '#cli/settings/tables.ts';
import { compareText } from '#cli/system/text/order.ts';
import { UNQUOTED_ARGUMENT } from '#cli/config/system.ts';
import { statSync, lstatSync, realpathSync } from 'node:fs';
import { createCheckCopy } from '#cli/engine/copies/files.ts';
import { runCheckTool } from '#cli/engine/run/tool-runs/tool.ts';
import { openFiles, walkFiles } from '#cli/system/files/open.ts';
import { findLocalPath, readUnlessMissing } from '#cli/system/paths.ts';
import type { SiteBuild } from '#cli/types/configurations/framework.ts';
import { formatToolOutput } from '#cli/engine/run/tool-runs/failures.ts';
import { detectPackageManager } from '#cli/repository/projects/package-manager.ts';
import type { CheckCode, PlannedCheck, CheckFinding, CheckSession } from '#cli/types/engine.ts';
import { BUILD_RULE, BUILD_SCRIPT, UNBUILT_SITE_NOTE } from '#cli/config/configurations/site.ts';

const SITE_BUILDS = Symbol('site builds');

const BUILT_FILES = Symbol('built files');

/**
Tell whether the build wrote its output folder. An output folder that is a link stops the check.
*/
function hasBuildFolder(copyRoot: string, folder: string): boolean {
    const built = readUnlessMissing(() => lstatSync(folder));
    if (built?.isSymbolicLink() === true) {
        const linkPath = relative(copyRoot, folder);
        throw new CheckStop(
            'error',
            `The build output folder is a link: ${sep === '/' ? linkPath : linkPath.split(sep).join('/')}`,
        );
    }
    return built?.isDirectory() === true;
}

async function runSiteBuild(session: CheckSession, planned: PlannedCheck, copyRoot: string): Promise<SiteBuild> {
    const site = getTable(planned.scope.settings, 'site');
    const folderPath = site.build_folder;
    const cwd = join(copyRoot, planned.scope.path);
    const { repository } = session;
    const command = site.build_command ?? [
        detectPackageManager(
            repository.root,
            (repository.index.length === 0 ? repository.files : repository.index).map(({ path }) => path),
            repository.files,
        ).name,
        ...BUILD_SCRIPT,
    ];
    const result = await runCheckTool(session, planned, command, { cwd });
    const folder = join(copyRoot, folderPath);
    const isBuilt = result.code === 0 && hasBuildFolder(copyRoot, folder);
    const failure =
        result.code === 0
            ? `It wrote no ${folderPath} folder. Set site.build_folder to the folder that the build writes.`
            : formatToolOutput(result);
    return { root: copyRoot, cwd, command, folder, built: isBuilt, failure };
}

function readSiteBuild(session: CheckSession, planned: PlannedCheck): Promise<SiteBuild> {
    return remember(session.cache, SITE_BUILDS, join(session.root, planned.scope.path), async () => {
        // A build can read tracked files at the repository root, such as the README, from outside its scope.
        const rootFiles = session.repository.index
            .map((indexFile) => indexFile.path)
            .filter((path) => !path.includes('/'));
        const folder = await createCheckCopy(session, planned, rootFiles);
        session.resources.push(folder);
        return runSiteBuild(session, planned, folder.path);
    });
}

async function checkSiteBuild(session: CheckSession, planned: PlannedCheck): Promise<CheckFinding[]> {
    const build = await readSiteBuild(session, planned);
    if (build.built) return [];
    const quotedCommand = build.command
        .map((argument) => (UNQUOTED_ARGUMENT.test(argument) ? argument : `'${argument.replaceAll("'", "'\"'\"'")}'`))
        .join(' ');
    return [
        {
            file: '',
            line: 1,
            rule: BUILD_RULE,
            message: `${quotedCommand} did not build the site.\n${build.failure}`,
        },
    ];
}

function listBuiltFiles(folder: string): string[] {
    const root = realpathSync.native(folder);
    const files = openFiles(root);
    const found: string[] = [];
    walkFiles(files, '', (path) => {
        const absolute = join(root, path);
        if (lstatSync(absolute).isDirectory()) return true;
        const target = realpathSync.native(absolute);
        if (findLocalPath(realpathSync.native(root), target) === undefined)
            throw new CheckStop('error', `The build output links outside the build folder: ${path}`);
        const stat = statSync(absolute);
        if (stat.isDirectory()) throw new CheckStop('error', `The build output entry is a directory link: ${path}`);
        if (stat.isFile()) found.push(path);
        return false;
    });
    return found.toSorted((left, right) => compareText(left, right));
}

/**
Read the site build of this run, which the first caller runs, with the files it wrote, and skip the check when the
build failed.
*/
export async function readSuccessfulBuild(
    session: CheckSession,
    planned: PlannedCheck,
): Promise<SiteBuild & { files: string[] }> {
    const build = await readSiteBuild(session, planned);
    if (!build.built) throw new CheckStop('skipped', UNBUILT_SITE_NOTE);
    const files = remember(session.cache, BUILT_FILES, build.folder, () => listBuiltFiles(build.folder));
    return { ...build, files };
}

export const SITE_BUILD_CHECKS: Readonly<Record<string, CheckCode>> = {
    'site/build': { check: checkSiteBuild },
};
