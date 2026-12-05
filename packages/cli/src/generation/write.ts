import { lstatSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { isInScope } from '#cli/repository/scopes.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import type { Repository } from '#cli/types/repository.ts';
import { installHooks } from '#cli/tools/installers/hooks.ts';
import type { Session, Generation } from '#cli/types/tools.ts';
import { VALE_TEMPORARY_NAME } from '#cli/config/tools/vale.ts';
import type { Files, FileContents } from '#cli/types/system.ts';
import { openFiles, walkFiles } from '#cli/system/files/open.ts';
import { buildGeneratedFiles } from '#cli/generation/generate.ts';
import { listOwnablePaths } from '#cli/generation/configs/paths.ts';
import { findBlockSpan } from '#cli/parsers/formats/managed-blocks.ts';
import { deleteStaleTemporaryPaths } from '#cli/system/files/temporary.ts';
import { buildLockfilePath } from '#cli/tools/installers/npm/lockfiles.ts';
import { isGspotPath, isGspotOwned } from '#cli/repository/files/ownership.ts';
import { readGspotGeneratedPatterns } from '#cli/repository/git/attributes.ts';
import { AGENTS_FILE, GITATTRIBUTES_FILE } from '#cli/config/parsers/formats.ts';
import type { ApplyReport, GeneratedWritePlans } from '#cli/types/generation.ts';
import { LEADING_PATH_SEGMENTS, INSTALLED_TOOL_FOLDERS } from '#cli/config/generation/files.ts';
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
): string[] {
    const disk = openFiles(session.root);
    const blockPaths = new Set([AGENTS_FILE, GITATTRIBUTES_FILE]);
    const installations = Object.values(INSTALLED_TOOL_FOLDERS);
    const ownPaths: string[] = [];
    walkFiles(disk, GSPOT_FOLDER, (path) => {
        if (isTemporaryPath(path) || installations.some((folder) => isInScope(path, folder))) return false;
        if (lstatSync(join(session.root, path)).isDirectory()) return true;
        ownPaths.push(path);
        return false;
    });
    const generatedPatterns = readGspotGeneratedPatterns(disk);
    const writtenPaths = new Set([
        ...ownPaths,
        ...session.repository.files.filter(({ kind }) => kind === 'generated').map(({ path }) => path),
        ...blockPaths,
    ]);
    return [...writtenPaths]
        .filter(
            (path) =>
                !isTemporaryPath(path) &&
                !installations.some((folder) => isInScope(path, folder)) &&
                !expected.has(path),
        )
        .filter((path) => {
            if ((isGspotPath(path) || ownablePaths.has(path)) && isGspotOwned(path, disk, generatedPatterns))
                return true;
            if (!blockPaths.has(path)) return false;
            const text = disk.read(path)?.bytes.toString('utf8');
            return text !== undefined && findBlockSpan(text, path) !== undefined;
        });
}

function deleteUnusedToolFolders(writer: Files, paths: ReadonlySet<string>): void {
    for (const [path, keep] of [
        [INSTALLED_TOOL_FOLDERS.npm, paths.has(GSPOT_PATHS.npmProject)],
        [INSTALLED_TOOL_FOLDERS.python, paths.has(GSPOT_PATHS.pythonProject)],
        [INSTALLED_TOOL_FOLDERS.vale, paths.has(GSPOT_PATHS.valeConfig)],
    ] as const) {
        if (!keep) writer.deleteTree(path);
    }
}

function listExpectedPaths(session: Pick<Session, 'toolPackageManager'>, generated: Generation): Set<string> {
    const paths = new Set([...generated.files, ...generated.blocks, ...generated.managedKeys].map((file) => file.path));
    const { toolPackageManager } = session;
    const project = generated.files.find((file) => file.path === GSPOT_PATHS.npmProject);
    if (toolPackageManager !== undefined && project !== undefined) paths.add(buildLockfilePath(toolPackageManager));
    for (const file of generated.files) {
        if (file.path === GSPOT_PATHS.miseProject) paths.add(GSPOT_PATHS.miseLockfile);
        else if (file.path === GSPOT_PATHS.pythonProject) paths.add(GSPOT_PATHS.uvLockfile);
    }
    return paths;
}

/**
Plan the writes that bring the generated files up to date, and write none. The plan covers each generated file, each
managed key and block in a file that the user owns, and the removal of each file or block that gspot wrote and no
longer generates. The stale check and the install read this one plan, so the check reports what the install changes.
`reviewed` holds the contents that the user saw before agreeing to a replacement.
*/
export function planGeneratedWrites(
    session: Session,
    generated: Generation,
    writer: Files,
    reviewed?: ReadonlyMap<string, FileContents | undefined>,
): GeneratedWritePlans {
    const expected = listExpectedPaths(session, generated);
    return {
        expected,
        replacements: planReplacements(
            writer,
            generated.files.map((file) => ({
                path: file.path,
                next: {
                    bytes: Buffer.from(file.content),
                    mode: file.executable === true ? EXECUTABLE_FILE : OWNER_WRITABLE_FILE,
                },
                previous: reviewed?.get(file.path),
            })),
        ),
        managedKeys: generated.managedKeys.map((output) => planManagedKeys(writer, output.path, output.keys)),
        blocks: generated.blocks.map((block) => planBlock(writer, block.path, block.body)),
        removals: planRemovals(writer, listStrayPaths(session, expected, listOwnablePaths(session))),
    };
}

/**
After the plans of the generated files are written, delete the tool folders that no generated project uses, and return
the report of what the plans changed. When the settings turn the hooks off, unset core.hooksPath at once, so Git does
not keep pointing at the removed hooks folder until the next install.
*/
export async function deleteUnusedInstallations(
    session: Session,
    writer: Files,
    plans: GeneratedWritePlans,
): Promise<ApplyReport> {
    const report: ApplyReport = {
        written: [],
        unchanged: [],
        deleted: [],
        updated: [],
        notes: [],
    };
    const { expected, replacements, managedKeys, blocks, removals } = plans;
    deleteUnusedToolFolders(writer, expected);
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

export async function writeGeneratedFiles(
    session: Session,
    generated: Generation,
    writer: Files,
): Promise<ApplyReport> {
    const plans = planGeneratedWrites(session, generated, writer);
    writePlans(writer, [...plans.replacements, ...plans.managedKeys, ...plans.blocks, ...plans.removals]);
    return deleteUnusedInstallations(session, writer, plans);
}

export async function writeEveryGeneratedFile(session: Session, writer: Files): Promise<ApplyReport> {
    const generated = buildGeneratedFiles(session);
    const folders = new Set(
        [...generated.files, ...generated.blocks, ...generated.managedKeys].map(({ path }) => dirname(path)),
    );
    for (const folder of folders) deleteStaleTemporaryPaths(writer, folder === '.' ? '' : folder, TEMPORARY_FILE_NAME);
    return writeGeneratedFiles(session, generated, writer);
}
