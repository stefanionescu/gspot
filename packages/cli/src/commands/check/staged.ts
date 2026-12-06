import { GspotError } from '#cli/system/errors.ts';
import type { CommandResult } from '#cli/types/system.ts';
import { runTreeCheck } from '#cli/commands/check/tree.ts';
import { copyRevision } from '#cli/engine/copies/revision.ts';
import { TOOL_PROJECTS } from '#cli/config/tools/installers.ts';
import { buildEmptyRunReport } from '#cli/engine/run/report.ts';
import { readTreeStatus } from '#cli/repository/revisions/changes.ts';
import type { CheckOptions, CheckCommandJson } from '#cli/types/commands.ts';
import { writeIndexTree, listUnstagedSetupPaths } from '#cli/repository/revisions/files.ts';

import {
    UNSTAGED_STATE,
    STAGE_SETUP_MESSAGE,
    UNSTAGED_TOOLS_NOTE,
    NOTHING_STAGED_MESSAGE,
} from '#cli/config/commands/check.ts';

async function assertSetupStaged(root: string, cancelSignal: AbortSignal): Promise<void> {
    const unstaged = await listUnstagedSetupPaths(root, cancelSignal);
    if (unstaged.length === 0) return;
    const names = new Intl.ListFormat('en', { type: 'conjunction' }).format(unstaged);
    throw new GspotError(
        'git',
        `${names} ${unstaged.length === 1 ? 'is' : 'are'} ${UNSTAGED_STATE}. ${STAGE_SETUP_MESSAGE}`,
    );
}

export async function runStagedCheck(
    root: string,
    options: CheckOptions,
    cancelSignal: AbortSignal,
): Promise<CommandResult<CheckCommandJson>> {
    const started = new Date();
    await assertSetupStaged(root, cancelSignal);
    const status = await readTreeStatus(root, cancelSignal);
    if (!status.hasStagedChanges) {
        const json = buildEmptyRunReport(options.stage ?? 'all', started, [NOTHING_STAGED_MESSAGE]);
        return { text: `${NOTHING_STAGED_MESSAGE}\n`, json, exitCode: 0 };
    }
    const { staged: stagedPaths, unstaged, untracked } = status;
    const unstagedPaths = new Set(unstaged);
    const selection = {
        content: 'index',
        paths: stagedPaths,
        unstagedChanges: stagedPaths.filter((path) => unstagedPaths.has(path)).length,
    } as const;
    // A check can read any tracked file, so checks run in place only when the disk holds the staged bytes of every one.
    if (!status.hasUnstagedChanges)
        return await runTreeCheck(root, options, cancelSignal, {
            session: { toolsRoot: root, untracked: { paths: [], unreadablePaths: untracked.unreadablePaths } },
            started,
            selection: { ...selection, reference: await writeIndexTree(root, cancelSignal) },
        });
    using copy = await copyRevision(root, { kind: 'index', paths: stagedPaths }, cancelSignal);
    // The tools on disk follow the tool files on disk, and the copy asks for the tools of the staged settings. Only a
    // tool project with a lockfile installs the tools that its file names.
    const toolFiles = TOOL_PROJECTS.filter(
        ({ file, lockfiles }) => lockfiles.length > 0 && unstagedPaths.has(file),
    ).map(({ file }) => file);
    return await runTreeCheck(copy.path, options, cancelSignal, {
        session: { toolsRoot: root, unreadablePaths: copy.unreadablePaths },
        started,
        selection: { ...selection, reference: copy.tree },
        ...(copy.dependencyNote !== undefined && { dependencyNote: copy.dependencyNote }),
        ...(toolFiles.length > 0 && {
            missingToolsNote: `${new Intl.ListFormat('en', { type: 'conjunction' }).format(toolFiles)} ${toolFiles.length === 1 ? 'has' : 'have'} ${UNSTAGED_TOOLS_NOTE}`,
        }),
    });
}
