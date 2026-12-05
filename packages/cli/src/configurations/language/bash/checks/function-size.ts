import type { Session } from '#cli/types/tools.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { countCodeLines } from '#cli/parsers/code/comments.ts';
import { listLimitFindings } from '#cli/configurations/limits.ts';
import type { CheckCode, CheckFinding } from '#cli/types/engine/run.ts';
import { readScripts } from '#cli/configurations/language/bash/checks/scripts.ts';
import { FUNCTION_SIZE_EXPLANATIONS } from '#cli/configurations/language/bash/explanations.ts';

async function checkBashFunctionSize(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const scripts = await readScripts(session, planned);
    const functions = scripts.flatMap((file) => file.functions.map((scriptFunction) => ({ file, scriptFunction })));
    const findings = await Promise.all(
        functions.map(async ({ file, scriptFunction }) => {
            const text = file.lines.slice(scriptFunction.start - 1, scriptFunction.end).join('\n');
            const counts = {
                max_function_lines: await countCodeLines(text, 'bash', session),
                max_function_branches: scriptFunction.branches,
                max_block_nesting: scriptFunction.nesting,
                max_function_assignments: scriptFunction.assignments,
            };
            return listLimitFindings(planned, 'bash', { name: scriptFunction.name, counts }).map((finding) => ({
                file: file.path,
                line: scriptFunction.start,
                ...finding,
            }));
        }),
    );
    return findings.flat();
}

export const BASH_FUNCTION_SIZE_CHECKS: Readonly<Record<string, CheckCode>> = {
    'bash/function-size': { check: checkBashFunctionSize, explanations: FUNCTION_SIZE_EXPLANATIONS },
};
