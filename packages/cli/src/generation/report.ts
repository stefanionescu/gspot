import { isInFolder } from '#cli/system/paths.ts';
import { GSPOT_FOLDER } from '#cli/config/system.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { readHooks } from '#cli/repository/setup/read.ts';
import type { Session, Generation } from '#cli/types/tools.ts';
import { TOOL_PROJECTS } from '#cli/config/tools/installers.ts';
import type { GeneratedFilesReport } from '#cli/types/generation.ts';
import { GENERATED_FILE_NOUN } from '#cli/config/generation/setup.ts';
import { listStaleLockfiles } from '#cli/tools/installers/projects.ts';

import {
    CHANGE_LABEL_WIDTH,
    HOOKS_CHANGED_NOTE,
    TOOLS_CHANGED_NOTE,
    STALE_LOCKFILE_NOTE,
} from '#cli/config/generation/files.ts';

export function listGeneratedChangeLines(report: GeneratedFilesReport): string[] {
    const lines: string[] = [];
    for (const [action, paths] of [
        ['wrote', report.written],
        ['updated', report.updated],
        ['removed', report.deleted],
    ] as const) {
        const gspotCount = paths.filter((path) => isInFolder(path, GSPOT_FOLDER)).length;
        const label = action.padEnd(CHANGE_LABEL_WIDTH);
        if (gspotCount > 0) {
            const generatedFiles = `${String(gspotCount)} ${GENERATED_FILE_NOUN}${gspotCount === 1 ? '' : 's'}`;
            lines.push(`${label}${generatedFiles} in ${GSPOT_FOLDER}/`);
        }
        lines.push(
            ...paths
                .filter((path) => path !== GSPOT_FOLDER && !path.startsWith(`${GSPOT_FOLDER}/`))
                .map((path) => `${label}${path}`),
        );
    }
    return lines;
}

export function formatApplyReport(report: GeneratedFilesReport): string {
    const lines = listGeneratedChangeLines(report);
    if (lines.length === 0) lines.push('Generated files: none changed.');
    lines.push(...report.notes.map((note) => `${'note'.padEnd(CHANGE_LABEL_WIDTH)}${note}`));
    return `${lines.join('\n')}\n`;
}

export async function listInstallNotes(
    session: Session,
    generated: Generation,
    report: GeneratedFilesReport,
): Promise<string[]> {
    const notes: string[] = [];
    const { hooksPath } = await readHooks(session.repository);
    if (
        session.settings.hooks.enabled &&
        hooksPath !== GSPOT_PATHS.hooks &&
        [...report.deleted, ...report.written].some(
            (path) => path === GSPOT_PATHS.hooks || path.startsWith(`${GSPOT_PATHS.hooks}/`),
        )
    )
        notes.push(HOOKS_CHANGED_NOTE);
    if (listStaleLockfiles(session, generated.files).length === 0) return notes;
    const hasToolChanges = TOOL_PROJECTS.some(
        ({ file, lockfiles }) => lockfiles.length > 0 && report.written.includes(file),
    );
    return [...notes, hasToolChanges ? TOOLS_CHANGED_NOTE : STALE_LOCKFILE_NOTE];
}
