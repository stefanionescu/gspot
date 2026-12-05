import type { Session } from '#cli/types/tools.ts';
import { stripVTControlCharacters } from 'node:util';
import { assertToolFindings } from '#cli/engine/run/tool-runs/failures.ts';
import type { CheckCode, PlannedCheck, CheckFinding, CheckSession } from '#cli/types/engine.ts';
import { readSupabaseProjectFile } from '#cli/configurations/platform/supabase/checks/project-file.ts';

import {
    runDenoFunction,
    normalizeDenoPath,
    listFunctionEntrypoints,
} from '#cli/configurations/platform/supabase/checks/deno/edge-functions.ts';
import {
    DENO_LOCATION,
    DENO_ERROR_LINE,
    DENO_CHECK_COMMAND,
    SUPABASE_CHECK_RULES,
    DENO_CHECK_EXPLANATIONS,
} from '#cli/config/configurations/supabase.ts';

/**
Read the type error that deno check printed first, at its location or else at the entrypoint. Output without a Deno
error line, such as the banner of a crash, gives no finding, so the failed run stops the check.
*/
function parseDenoCheckFindings(session: Session, entrypoint: string, stderr: string): CheckFinding[] {
    const output = stripVTControlCharacters(stderr);
    const first = output.split('\n').find((line) => line.trim() !== '');
    if (first === undefined || !DENO_ERROR_LINE.test(output)) return [];
    const place = DENO_LOCATION.exec(output)?.groups;
    const file = place?.['file'] === undefined ? entrypoint : normalizeDenoPath(session.root, place['file']);
    return [
        {
            file,
            line: Number(place?.['line'] ?? 1),
            rule: SUPABASE_CHECK_RULES.typeError,
            message: first.trim(),
        },
    ];
}

async function checkDenoCheck(session: CheckSession, planned: PlannedCheck): Promise<CheckFinding[]> {
    const findings: CheckFinding[] = [];
    const parsed = readSupabaseProjectFile(session, planned);
    if (parsed !== undefined && 'error' in parsed) return [parsed.error];
    const entrypoints = listFunctionEntrypoints(planned, parsed?.value);
    for (const entrypoint of entrypoints) {
        const result = await runDenoFunction(session, planned, {
            command: DENO_CHECK_COMMAND,
            entrypoint,
            target: entrypoint.path,
        });
        if (result.code === 0) continue;
        const errors = parseDenoCheckFindings(session, entrypoint.path, result.stderr);
        findings.push(...assertToolFindings(result, errors, planned.tool?.name ?? planned.check.id));
    }
    return findings;
}

export const SUPABASE_DENO_CHECK_CHECKS: Readonly<Record<string, CheckCode>> = {
    'supabase/deno-check': { check: checkDenoCheck, explanations: DENO_CHECK_EXPLANATIONS },
};
