import type { Session } from '#cli/types/tools.ts';
import { listCheckedFiles } from '#cli/engine/plan/files.ts';
import { MAIN_FUNCTION } from '#cli/config/configurations/shared.ts';
import { readScripts } from '#cli/configurations/language/bash/checks/scripts.ts';
import type { CheckCode, PlannedCheck, CheckFinding } from '#cli/types/engine.ts';
import { ZSH_TAG, BATS_TAG, BATS_HOOKS, NEVER_CALLED_RULE } from '#cli/config/configurations/bash/scripts.ts';

/**
Report functions that no script in the scope calls. A script can call a function that another script defines, because
a main script sources its helpers together, and bats loads them. Exclude main, the bats hooks, and the functions of zsh
files, because zsh calls hook functions such as precmd itself. The calls in zsh files still count.
*/
async function checkUnusedFunctions(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const scripts = await readScripts(session, { ...planned, files: listCheckedFiles(planned) });
    const called = new Set(scripts.flatMap((file) => file.calls.map((call) => call.name)));
    const bats = new Set(planned.files.filter((file) => file.tags.includes(BATS_TAG)).map((file) => file.path));
    const zsh = new Set(planned.files.filter((file) => file.tags.includes(ZSH_TAG)).map((file) => file.path));
    return scripts.flatMap((file) =>
        file.functions
            .filter(
                (scriptFunction) =>
                    scriptFunction.name !== MAIN_FUNCTION &&
                    !zsh.has(file.path) &&
                    !(bats.has(file.path) && BATS_HOOKS.has(scriptFunction.name)) &&
                    !called.has(scriptFunction.name),
            )
            .map((scriptFunction) => ({
                file: file.path,
                line: scriptFunction.start,
                rule: NEVER_CALLED_RULE,
                message: `No script in this scope calls ${scriptFunction.name}. Delete it, or call it.`,
            })),
    );
}

export const BASH_UNUSED_FUNCTIONS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'bash/unused-functions': { check: checkUnusedFunctions },
};
