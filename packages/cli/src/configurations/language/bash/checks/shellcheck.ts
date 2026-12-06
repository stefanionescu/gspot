import { DEFAULT_DIALECT } from '#cli/config/repository/files.ts';
import { runCommandBatches } from '#cli/engine/run/tool-runs/check.ts';
import type { CheckCode, CheckResult, CheckSession, PlannedCheck } from '#cli/types/engine.ts';

import {
    BATS_TAG,
    BATS_FLAG,
    SCRIPT_SHEBANG_TAG,
    SHELLCHECK_DIALECT_FLAG,
} from '#cli/config/configurations/bash/scripts.ts';

/**
Runs ShellCheck. A script whose shebang names a shell that gspot tags, or whose name ends in `.bash`, keeps the dialect
that ShellCheck reads from it, and any other script gets the Bash dialect. A bats file leaves out the warnings that do
not fit how bats runs it.
*/
async function checkShellcheck(session: CheckSession, planned: PlannedCheck): Promise<CheckResult> {
    const groups = Map.groupBy(planned.files, (file) => {
        if (file.tags.includes(BATS_TAG)) return BATS_FLAG;
        if (file.path.endsWith(`.${DEFAULT_DIALECT}`) || file.tags.includes(SCRIPT_SHEBANG_TAG)) return undefined;
        return `${SHELLCHECK_DIALECT_FLAG}${DEFAULT_DIALECT}`;
    });
    if (planned.check.command === undefined) throw new Error(`${planned.check.id} has check code but no command.`);
    const { command } = planned.check;
    return runCommandBatches(
        session,
        planned,
        [...groups].map(([flag, files]) => ({
            files,
            command: flag === undefined ? command : command.toSpliced(1, 0, flag),
        })),
    );
}

export const BASH_SHELLCHECK_CHECKS: Readonly<Record<string, CheckCode>> = {
    'bash/shellcheck': { run: checkShellcheck },
};
