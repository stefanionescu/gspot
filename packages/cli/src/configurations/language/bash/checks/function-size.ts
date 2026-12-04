import { getLimit } from '#cli/settings/tables.ts';
import type { Session } from '#cli/types/tools.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { countCodeLines } from '#cli/parsers/code/comments.ts';
import { COUNT_LIMITS } from '#cli/config/configurations/bash.ts';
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
            return COUNT_LIMITS.flatMap(({ limit, rule, noun }) => {
                const maximum = getLimit(planned.scope.settings, limit, 'bash');
                const count = counts[limit];
                return count <= maximum
                    ? []
                    : [
                          {
                              file: file.path,
                              line: scriptFunction.start,
                              rule,
                              message: `${scriptFunction.name} has ${String(count)} ${noun}, over the limit of ${String(maximum)}.`,
                          },
                      ];
            });
        }),
    );
    return findings.flat();
}

export const BASH_FUNCTION_SIZE_CHECKS: Readonly<Record<string, CheckCode>> = {
    'bash/function-size': { check: checkBashFunctionSize, explanations: FUNCTION_SIZE_EXPLANATIONS },
};
