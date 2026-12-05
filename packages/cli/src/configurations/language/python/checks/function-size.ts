import type { Session } from '#cli/types/tools.ts';
import { readPythonFiles } from '#cli/parsers/code/python.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { countCodeLines } from '#cli/parsers/code/comments.ts';
import { listLimitFindings } from '#cli/configurations/limits.ts';
import type { CheckCode, CheckFinding } from '#cli/types/engine/run.ts';

async function checkPythonFunctionSize(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const { functions } = await readPythonFiles({
        cache: session.cache,
        resources: session.resources,
        files: planned.files,
    });
    const findings = await Promise.all(
        functions.map(async ({ node, name, path }) => {
            const counts = { max_function_lines: await countCodeLines(node, 'python', session) };
            return listLimitFindings(planned, 'python', { name, counts }).map((finding) => ({
                file: path,
                line: node.startPosition.row + 1,
                ...finding,
            }));
        }),
    );
    return findings.flat();
}

export const PYTHON_FUNCTION_SIZE_CHECKS: Readonly<Record<string, CheckCode>> = {
    'python/function-size': { check: checkPythonFunctionSize },
};
