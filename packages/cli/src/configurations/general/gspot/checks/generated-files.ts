import { INSTALL_HELP } from '#cli/config/tools/programs.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { TOOL_PROJECTS } from '#cli/config/tools/installers.ts';
import { GENERATED_FILE_FINDINGS } from '#cli/config/configurations/gspot.ts';
import { GENERATED_FILE_EXPLANATIONS } from '#cli/configurations/general/gspot/explanations.ts';
import type { CheckCode, CheckFinding, CheckSession, CheckRunOptions } from '#cli/types/engine/run.ts';

function checkGeneratedFiles(
    session: CheckSession,
    _planned: PlannedCheck,
    options: Pick<CheckRunOptions, 'verbose'>,
): CheckFinding[] {
    const stale = session.generation.listStaleFiles(session, options);
    const lockfiles = new Set(TOOL_PROJECTS.flatMap((project) => project.lockfiles));
    return stale.map((staleFile) => {
        const { diff } = staleFile;
        return {
            file: staleFile.path,
            rule: staleFile.kind,
            message: GENERATED_FILE_FINDINGS[staleFile.kind].message,
            help: lockfiles.has(staleFile.path) ? INSTALL_HELP : GENERATED_FILE_FINDINGS[staleFile.kind].help,
            // Only gspot install writes a tool lockfile, because locking the tools needs the network.
            fixable: staleFile.kind === 'stray' || !lockfiles.has(staleFile.path),
            ...(diff !== undefined && { diff }),
        };
    });
}

export const GSPOT_GENERATED_FILES_CHECKS: Readonly<Record<string, CheckCode>> = {
    'gspot/generated-files': {
        check: checkGeneratedFiles,
        fix: (session) => session.generation.writeStaleFiles(session),
        explanations: GENERATED_FILE_EXPLANATIONS,
    },
};
