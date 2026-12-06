import { sep } from 'node:path';
import { listCheckedFiles } from '#cli/engine/plan/files.ts';
import { formatIgnoreCommand } from '#cli/settings/ignores.ts';
import { runCheckTool } from '#cli/engine/run/tool-runs/tool.ts';
import type { CheckCode, CheckFinding, CheckSession, PlannedCheck } from '#cli/types/engine.ts';

import {
    PYTHON_RULES,
    VULTURE_COMMAND,
    VULTURE_FINDING,
    VULTURE_EXPLANATIONS,
} from '#cli/config/configurations/python.ts';

function parseVultureFinding(line: string, selected: ReadonlySet<string>): CheckFinding[] {
    const groups = VULTURE_FINDING.exec(line)?.groups;
    if (groups === undefined) return [];
    const reportedPath = groups['file'] ?? '';
    const file = sep === '/' ? reportedPath : reportedPath.split(sep).join('/');
    if (!selected.has(file)) return [];
    const at = { file, line: Number(groups['line']) };
    const { kind, name, statement } = groups;
    if (kind === undefined || name === undefined)
        return [
            {
                ...at,
                rule: PYTHON_RULES.unreachableCode,
                message: `The code after ${String(statement)} never runs. Delete it.`,
            },
        ];
    const command = formatIgnoreCommand('ignore', { check: 'python/vulture', paths: [file] });
    const message = `No code uses the ${kind} ${name}. Delete it, or, when code that vulture cannot see uses it by name, record that with ${command}.`;
    return [{ ...at, rule: `unused-${kind}`, message }];
}

/**
Runs vulture over every Python file of the scope, so that a use in any file counts, and reports the findings in the
files of this run.
*/
async function checkVulture(session: CheckSession, planned: PlannedCheck): Promise<CheckFinding[]> {
    const sources = listCheckedFiles({ ...planned, files: session.repository.files }).map((file) => file.path);
    if (sources.length === 0) return [];
    const result = await runCheckTool(session, planned, [...VULTURE_COMMAND, ...sources], {
        cwd: session.root,
        exitCodes: planned.check.exit_codes ?? [],
    });
    const selected = new Set(planned.files.map((file) => file.path));
    return result.stdout.split('\n').flatMap((line) => parseVultureFinding(line, selected));
}

export const PYTHON_VULTURE_CHECKS: Readonly<Record<string, CheckCode>> = {
    'python/vulture': { check: checkVulture, explanations: VULTURE_EXPLANATIONS },
};
