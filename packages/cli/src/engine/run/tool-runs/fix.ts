import { posix } from 'node:path';
import { CheckStop } from '#cli/system/errors.ts';
import { getCommandTool } from '#cli/manifests/tools.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { SYMLINK_TAG } from '#cli/config/repository/files.ts';
import { stripIgnoredFiles } from '#cli/engine/plan/files.ts';
import { isSameContents } from '#cli/system/files/bounded.ts';
import type { FileSystem, SpawnResult } from '#cli/types/system.ts';
import { listCopyFiles } from '#cli/engine/run/tool-runs/configs.ts';
import { walkFiles, openFileSystem } from '#cli/system/files/open.ts';
import { isReportedCrash } from '#cli/engine/run/tool-runs/failures.ts';
import { createCopy, createCheckCopy } from '#cli/engine/copies/files.ts';
import { prepareCommandLaunch, runPooledToolProcess } from '#cli/engine/run/tool-runs/launch.ts';
import { GSPOT_FOLDER, GIT_METADATA_NAME, INSTALLED_DEPENDENCY_FOLDERS } from '#cli/config/system.ts';
import type { FixRun, FixFiles, CommandFix, CheckSession, PlannedCheck, FixerPlannedCheck } from '#cli/types/engine.ts';

function findFixFailure(planned: PlannedCheck, result: SpawnResult): string | undefined {
    const { check } = planned;
    if (!isReportedCrash(check, planned.tool, result) && (result.code === 0 || check.exit_codes !== undefined))
        return undefined;
    const detail = [result.stderr.trim(), result.stdout.trim()].filter((text) => text !== '').join('\n');
    if (detail !== '') return detail;
    const exitText = result.signal === undefined ? `exit ${String(result.code)}` : `stopped by ${result.signal}`;
    return `${planned.tool?.name ?? planned.check.id} failed (${exitText})`;
}

/**
A formatter may read a local script, a tsconfig or a generated configuration outside its input list. Copy the
supporting files, but take the inputs from the last successful round. Only those paths can come back.
*/
async function copyFixFiles(session: CheckSession, planned: FixerPlannedCheck, paths: string[]) {
    const selected = new Set(paths);
    const configs = listCopyFiles(session, { ...planned, files: [] }, planned.check.fix);
    if (planned.check.run_in_copy === true) {
        const fileSystem = openFileSystem(session.root);
        const available = configs.filter((path) => fileSystem.readStats(path) !== undefined);
        return createCopy(session, available, [], planned.scope.path);
    }
    const support = session.repository.files.filter(
        (file) => !selected.has(file.path) && !file.tags.includes(SYMLINK_TAG),
    );
    return createCheckCopy(session, { ...planned, files: support }, configs);
}

/**
A custom fixer may create a new file that matches its paths. Ignore scratch files, paths outside the selection,
and links. The final comparison also refuses a new path if something already occupies it in the working tree.
*/
function listCreatedFiles(
    session: CheckSession,
    planned: PlannedCheck,
    fileSystem: FileSystem,
    drafts: FixFiles,
): string[] {
    if (
        planned.configuration !== undefined ||
        planned.narrowedPaths !== undefined ||
        planned.check.run_in_copy === true
    )
        return [];
    const isSelected = buildPathMatcher(planned.check.files?.paths ?? []);
    const paths: string[] = [];
    walkFiles(fileSystem, '', (path) => {
        const name = posix.basename(path);
        if (name === GIT_METADATA_NAME || name === GSPOT_FOLDER || INSTALLED_DEPENDENCY_FOLDERS.has(name)) return false;
        const stats = fileSystem.readStats(path);
        if (stats === undefined) return false;
        if (stats.isFile()) paths.push(path);
        return stats.isDirectory();
    });
    const created = paths
        .filter((path) => !session.repository.paths.has(path) && !drafts.has(path) && isSelected(path))
        .map((path) => ({ path }));
    return stripIgnoredFiles(created, planned.check, planned.scope).files.map(({ path }) => path);
}

function writeDrafts(fileSystem: FileSystem, paths: string[], drafts: FixFiles): void {
    for (const path of paths) {
        const input = drafts.get(path);
        if (input !== undefined) fileSystem.write(path, input);
        else if (fileSystem.read(path) !== undefined) fileSystem.deleteFile(path);
    }
}

function readFixResult(
    check: string,
    fileSystem: FileSystem,
    drafts: FixFiles,
    { paths, refusal }: { paths: string[]; refusal: Awaited<ReturnType<CommandFix>> },
): FixRun {
    const contents: FixFiles = new Map();
    const changed: string[] = [];
    for (const path of paths) {
        if (refusal?.refused.includes(path) === true) continue;
        const value = fileSystem.read(path);
        contents.set(path, value);
        if (!isSameContents(drafts.get(path), value)) changed.push(path);
    }
    const result =
        refusal === undefined
            ? { check, changed, status: changed.length === 0 ? ('unchanged' as const) : ('changed' as const) }
            : { check, changed, status: 'failed' as const, note: refusal.note };
    return { result, contents };
}

export function listFixPaths(checks: readonly PlannedCheck[]): string[] {
    const paths = new Set<string>();
    for (const { files, triggerPaths } of checks) {
        for (const file of files) paths.add(file.path);
        for (const path of triggerPaths) paths.add(path);
    }
    return [...paths];
}

export async function runFixCommand(
    session: CheckSession,
    planned: FixerPlannedCheck,
    drafts: FixFiles,
): Promise<FixRun> {
    const paths = listFixPaths([planned]);
    using copy = await copyFixFiles(session, planned, paths);
    const fileSystem = openFileSystem(copy.path);
    writeDrafts(fileSystem, paths, drafts);
    const [name] = planned.check.fix;
    const tool = planned.tool?.name === name ? planned.tool : getCommandTool(readConfigurations().values(), name);
    const selected = { ...planned, tool };
    const setup = await prepareCommandLaunch(session, selected, { tool, command: planned.check.fix, root: copy.path });
    if ('status' in setup) throw new CheckStop('error', setup.note);
    using launch = setup;
    async function runFixCommands(): Promise<void> {
        for (const command of launch.commandLines) {
            const { result, failure } = await runPooledToolProcess(session, command.commandArguments, {
                cwd: launch.cwd,
                env: launch.env,
                name: planned.check.id,
            });
            session.cancelSignal?.throwIfAborted();
            const note = failure?.note ?? findFixFailure(selected, result);
            if (note !== undefined) throw new CheckStop('error', note);
        }
    }
    let refusal: Awaited<ReturnType<CommandFix>>;
    if (planned.fixCommand === undefined) await runFixCommands();
    else refusal = await planned.fixCommand(session, planned, fileSystem, runFixCommands);
    session.cancelSignal?.throwIfAborted();
    const created = listCreatedFiles(session, planned, fileSystem, drafts);
    return readFixResult(planned.check.id, fileSystem, drafts, { paths: [...paths, ...created], refusal });
}
