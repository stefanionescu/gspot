import { GspotError } from '#cli/system/errors.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { writePlans } from '#cli/repository/files/writes.ts';
import { isSameContents } from '#cli/system/files/bounded.ts';
import type { FileSystem, FileContents } from '#cli/types/system.ts';
import { DROPPED_LINE_SETTINGS } from '#cli/config/generation/setup.ts';
import { readHead, listCommittedPaths } from '#cli/repository/revisions/files.ts';
import { isUnreadablePrettierConfig } from '#cli/generation/setup/format/prettier.ts';
import type { WritePlan, ManagedKeys, RepositorySetup, ConflictingConfig } from '#cli/types/repository.ts';
import type { InitPlan, FormatSources, ConflictSearch, ConflictingConfigs } from '#cli/types/generation.ts';

function isEditedInPlace(config: ConflictingConfig, fileEdits: ManagedKeys[]): boolean {
    return fileEdits.some(
        (output) => output.path === config.path && output.keys.some((field) => field.keyPath[0] === config.key),
    );
}

function addConflictingConfig(
    file: ConflictingConfig,
    conflicts: ConflictingConfigs,
    formatSources: FormatSources,
): void {
    const { tool, path, shared, table, key } = file;
    if (shared) {
        conflicts.kept.push({
            path,
            note: `${table ?? key ?? tool} settings stay here, and the generated file for ${tool} takes over. Delete the section; the generated file replaces it.`,
        });
        return;
    }
    const text = conflicts.reviewed.get(path)?.bytes.toString('utf8') ?? '';
    conflicts.deleted.push({
        path,
        tool,
        unreadablePrettier: tool === 'prettier' && isUnreadablePrettierConfig(path, text, formatSources),
        dropsLineEndings: DROPPED_LINE_SETTINGS.test(text),
    });
}

export function readConflictingConfigs(
    root: string,
    repositorySetup: RepositorySetup,
    { tools, managedKeys, formatSources }: ConflictSearch,
): ConflictingConfigs {
    const conflicts: ConflictingConfigs = { reviewed: new Map(), deleted: [], kept: [], changed: [] };
    const owned = repositorySetup.conflictingConfigs.filter(({ tool }) => tools.has(tool));
    const fileSystem = openFileSystem(root);
    const paths = new Set(owned.filter((file) => !file.shared).map((file) => file.path));
    for (const path of paths) {
        conflicts.reviewed.set(path, fileSystem.read(path));
    }
    for (const edit of managedKeys) {
        conflicts.reviewed.set(edit.path, fileSystem.read(edit.path));
        conflicts.changed.push({
            path: edit.path,
            note: `managed ${edit.keys.map((field) => field.keyPath.join('.')).join(', ')} fields; other content stays`,
        });
    }
    for (const file of owned) {
        if (file.shared && isEditedInPlace(file, managedKeys)) continue;
        addConflictingConfig(file, conflicts, formatSources);
    }
    return conflicts;
}

/**
Refuse to replace a config file unless Git holds it unchanged in the last commit, so that the user can restore it.
*/
export async function assertFilesCommitted(root: string, paths: string[]): Promise<void> {
    const head = await readHead(root);
    const committed = head === undefined ? new Set<string>() : await listCommittedPaths(root, paths, head);
    const uncommitted = paths.filter((path) => !committed.has(path));
    if (uncommitted.length === 0) return;
    const pronoun = uncommitted.length === 1 ? 'it' : 'them';
    throw new GspotError(
        'arguments',
        `init replaces ${uncommitted.join(', ')}, and Git does not hold ${pronoun} unchanged at HEAD. Commit ${pronoun} or move ${pronoun} away, then run gspot init again.`,
    );
}

/**
Delete the config files that init replaces, and keep each one that changed after init read it.
*/
export function deleteConflictingConfigs(
    fileSystem: FileSystem,
    deleted: InitPlan['deleted'],
    reviewed: ReadonlyMap<string, FileContents | undefined>,
): string[] {
    const skippedDeletions: string[] = [];
    const plans: WritePlan[] = [];
    for (const file of deleted) {
        const previous = reviewed.get(file.path);
        if (previous === undefined || !isSameContents(fileSystem.read(file.path), previous))
            skippedDeletions.push(file.path);
        else plans.push({ path: file.path, status: 'changed' });
    }
    writePlans(fileSystem, plans);
    return skippedDeletions;
}
