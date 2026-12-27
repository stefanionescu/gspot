import { lstatSync } from 'node:fs';
import { isInFolder } from '#cli/system/paths.ts';
import { join, dirname, basename } from 'node:path';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import type { Repository } from '#cli/types/repository.ts';
import { parseJsonFile } from '#cli/parsers/formats/json.ts';
import { installHooks } from '#cli/tools/installers/hooks.ts';
import type { Session, Generation } from '#cli/types/tools.ts';
import { SETTINGS_FILE } from '#cli/config/repository/files.ts';
import { TOOL_PROJECTS } from '#cli/config/tools/installers.ts';
import { VALE_TEMPORARY_NAME } from '#cli/config/tools/vale.ts';
import { buildGeneratedFiles } from '#cli/generation/generate.ts';
import { isGspotOwned } from '#cli/repository/files/ownership.ts';
import { listOwnablePaths } from '#cli/generation/configs/paths.ts';
import type { FileSystem, FileContents } from '#cli/types/system.ts';
import { walkFiles, openFileSystem } from '#cli/system/files/open.ts';
import { findBlockSpan } from '#cli/parsers/formats/managed-blocks.ts';
import { LEADING_PATH_SEGMENTS } from '#cli/config/generation/files.ts';
import { deleteStaleTemporaryPaths } from '#cli/system/files/temporary.ts';
import { selectLockfileName } from '#cli/tools/installers/npm/lockfiles.ts';
import { readGspotGeneratedPatterns } from '#cli/repository/git/attributes.ts';
import { AGENTS_FILE, GITATTRIBUTES_FILE } from '#cli/config/parsers/formats.ts';
import type { GeneratedWritePlans, GeneratedFilesReport } from '#cli/types/generation.ts';
import { GSPOT_FOLDER, EXECUTABLE_FILE, OWNER_WRITABLE_FILE, TEMPORARY_FILE_NAME } from '#cli/config/system.ts';

import {
    planBlock,
    writePlans,
    planRemovals,
    planManagedKeys,
    planReplacements,
} from '#cli/repository/files/writes.ts';

function isTemporaryPath(path: string): boolean {
    if (TEMPORARY_FILE_NAME.test(basename(path))) return true;
    const [folder, name] = path.split('/', LEADING_PATH_SEGMENTS);
    return folder === GSPOT_FOLDER && name !== undefined && VALE_TEMPORARY_NAME.test(name);
}

function listStrayPaths(
    session: { root: string; repository: Repository },
    expected: ReadonlySet<string>,
    ownablePaths: ReadonlySet<string>,
    previous: ReadonlyMap<string, unknown>,
): string[] {
    const fileSystem = openFileSystem(session.root);
    const blockPaths = new Set([AGENTS_FILE, GITATTRIBUTES_FILE]);
    const installations = TOOL_PROJECTS.flatMap(({ folder }) => folder ?? []);
    const ownPaths: string[] = [];
    walkFiles(fileSystem, GSPOT_FOLDER, (path) => {
        if (isTemporaryPath(path) || installations.some((folder) => isInFolder(path, folder))) return false;
        if (lstatSync(join(session.root, path)).isDirectory()) return true;
        ownPaths.push(path);
        return false;
    });
    const generatedPatterns = readGspotGeneratedPatterns(fileSystem);
    const writtenPaths = new Set([
        ...ownPaths,
        ...session.repository.files
            .filter(({ kind, path }) => kind === 'generated' || previous.has(path))
            .map(({ path }) => path),
        ...blockPaths,
    ]);
    return [...writtenPaths]
        .filter(
            (path) =>
                !isTemporaryPath(path) &&
                !installations.some((folder) => isInFolder(path, folder)) &&
                !expected.has(path),
        )
        .filter((path) => {
            if (previous.has(path)) return true;
            if (
                (isInFolder(path, GSPOT_FOLDER) || ownablePaths.has(path)) &&
                isGspotOwned(path, fileSystem, generatedPatterns)
            )
                return true;
            if (!blockPaths.has(path)) return false;
            const text = fileSystem.read(path)?.bytes.toString('utf8');
            return text !== undefined && findBlockSpan(path, text) !== undefined;
        });
}

function deleteUnusedToolFolders(fileSystem: FileSystem, paths: ReadonlySet<string>): void {
    for (const { file, folder } of TOOL_PROJECTS)
        if (folder !== undefined && !paths.has(file)) fileSystem.deleteTree(folder);
}

/**
List the paths that the generation writes, with the lockfile of each tool project among them. The npm tool project has
one lockfile for each package manager, and the tool package manager of the session picks it.
*/
function listExpectedPaths(session: Pick<Session, 'toolPackageManager'>, generated: Generation): Set<string> {
    const paths = new Set([...generated.files, ...generated.blocks, ...generated.managedKeys].map((file) => file.path));
    const { toolPackageManager } = session;
    const npmLockfile =
        toolPackageManager === undefined ? undefined : `${GSPOT_FOLDER}/${selectLockfileName(toolPackageManager)}`;
    const lockfiles = TOOL_PROJECTS.filter(({ file }) => paths.has(file)).flatMap((project) =>
        project.lockfiles.filter((lockfile) => project.lockfiles.length === 1 || lockfile === npmLockfile),
    );
    return new Set([...paths, ...lockfiles]);
}

/**
After the plans of the generated files are written, delete the tool folders that no generated project uses, and return
the report of what the plans changed. When the settings turn the hooks off, unset core.hooksPath at once, so Git does
not keep pointing at the removed hooks folder until the next install.
*/
async function deleteUnusedInstallations(
    session: Session,
    fileSystem: FileSystem,
    plans: GeneratedWritePlans,
): Promise<GeneratedFilesReport> {
    const report: GeneratedFilesReport = {
        written: [],
        unchanged: [],
        deleted: [],
        updated: [],
        notes: [],
    };
    const { expected, replacements, managedKeys, blocks, removals } = plans;
    deleteUnusedToolFolders(fileSystem, expected);
    report.written.push(...replacements.filter((plan) => plan.status === 'changed').map((plan) => plan.path));
    report.unchanged.push(...replacements.filter((plan) => plan.status === 'unchanged').map((plan) => plan.path));
    report.updated.push(
        ...[...blocks, ...managedKeys].filter((plan) => plan.status === 'changed').map((plan) => plan.path),
    );
    const pruned = removals.filter((plan) => plan.status === 'changed');
    report.deleted.push(...pruned.filter((plan) => plan.after === undefined).map(({ path }) => path));
    report.updated.push(...pruned.filter((plan) => plan.after !== undefined).map(({ path }) => path));
    if (!session.settings.hooks.enabled) {
        const { note } = await installHooks(session, []);
        if (note !== '') report.notes.push(note);
    }
    return report;
}

/**
Plan the writes that bring the generated files up to date, and write none. The plan covers each generated file, each
managed key and block in a file that the user owns, and the removal of each file or block that gspot wrote and no
longer generates. The stale check and the install read this one plan, so the check reports what the install changes.
`reviewed` holds the contents that the user saw before agreeing to a replacement. The managed keys of one file make one
plan, because of two plans made from the same bytes, the one written last drops the edit of the other.
*/
export function planGeneratedWrites(
    session: Session,
    generated: Generation,
    fileSystem: FileSystem,
    reviewed?: ReadonlyMap<string, FileContents | undefined>,
): GeneratedWritePlans {
    const expected = listExpectedPaths(session, generated);
    // A path can disappear from the manifests between installs. A previous digest identifies the bytes at that
    // destination. Only the repository listing supplies paths to remove.
    const saved = fileSystem.read(GSPOT_PATHS.outputs);
    const outputs = saved === undefined ? {} : parseJsonFile(GSPOT_PATHS.outputs, saved.bytes.toString('utf8'));
    const previous = new Map(Object.entries(outputs));

    return {
        expected,
        replacements: planReplacements(
            fileSystem,
            generated.files.map((file) => ({
                path: file.path,
                next: {
                    bytes: Buffer.from(file.content),
                    mode: file.executable === true ? EXECUTABLE_FILE : OWNER_WRITABLE_FILE,
                },
                previous: reviewed?.get(file.path),
            })),
        ),
        managedKeys: [...Map.groupBy(generated.managedKeys, (output) => output.path)].map(([path, outputs]) =>
            planManagedKeys(
                fileSystem,
                path,
                outputs.flatMap((output) => output.keys),
            ),
        ),
        blocks: generated.blocks.map((block) => planBlock(fileSystem, block.path, block.body)),
        removals: planRemovals(
            fileSystem,
            listStrayPaths(session, expected, listOwnablePaths(session), previous),
            previous,
        ),
    };
}

export async function writeGeneratedFiles(
    session: Session,
    generated: Generation,
    fileSystem: FileSystem,
    options: {
        settings?: { text: string; previous?: FileContents };
        reviewed?: ReadonlyMap<string, FileContents | undefined>;
    } = {},
): Promise<GeneratedFilesReport> {
    const { settings, reviewed } = options;
    const plans = planGeneratedWrites(session, generated, fileSystem, reviewed);
    const settingsPlan =
        settings === undefined
            ? []
            : planReplacements(fileSystem, [
                  {
                      path: SETTINGS_FILE,
                      previous: settings.previous,
                      next: { bytes: Buffer.from(settings.text), mode: settings.previous?.mode ?? OWNER_WRITABLE_FILE },
                  },
              ]);
    writePlans(fileSystem, [
        ...settingsPlan,
        ...plans.replacements,
        ...plans.managedKeys,
        ...plans.blocks,
        ...plans.removals,
    ]);
    return deleteUnusedInstallations(session, fileSystem, plans);
}

export async function writeEveryGeneratedFile(session: Session, fileSystem: FileSystem): Promise<GeneratedFilesReport> {
    const generated = buildGeneratedFiles(session);
    const report = await writeGeneratedFiles(session, generated, fileSystem);
    const folders = new Set(
        [...generated.files, ...generated.blocks, ...generated.managedKeys].map(({ path }) => dirname(path)),
    );
    for (const folder of folders)
        deleteStaleTemporaryPaths(fileSystem, folder === '.' ? '' : folder, TEMPORARY_FILE_NAME);
    return report;
}
