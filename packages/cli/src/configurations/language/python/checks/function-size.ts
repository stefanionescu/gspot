import { getLimit } from '#cli/settings/tables.ts';
import type { Session } from '#cli/types/tools.ts';
import { readPythonFiles } from '#cli/parsers/code/python.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { countCodeLines } from '#cli/parsers/code/comments.ts';
import { PYTHON_RULES } from '#cli/config/configurations/python.ts';
import type { CheckCode, CheckFinding } from '#cli/types/engine/run.ts';

async function checkPythonFunctionSize(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const limit = getLimit(planned.scope.settings, 'max_function_lines', 'python');
    const { functions } = await readPythonFiles({
        cache: session.cache,
        resources: session.resources,
        files: planned.files,
    });
    const findings = await Promise.all(
        functions.map(async ({ node, name, path }) => {
            const count = await countCodeLines(node.text, 'python', session);
            return count <= limit
                ? []
                : [
                      {
                          file: path,
                          line: node.startPosition.row + 1,
                          rule: PYTHON_RULES.functionLines,
                          message: `${name} has ${String(count)} code lines, over the limit of ${String(limit)}.`,
                      },
                  ];
        }),
    );
    return findings.flat();
}

export const PYTHON_FUNCTION_SIZE_CHECKS: Readonly<Record<string, CheckCode>> = {
    'python/function-size': { check: checkPythonFunctionSize },
};
