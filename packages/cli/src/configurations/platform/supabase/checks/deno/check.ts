import type { Session } from '#cli/types/tools.ts';
import { stripVTControlCharacters } from 'node:util';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import type { CheckCode, CheckFinding, CheckSession } from '#cli/types/engine/run.ts';
import { DENO_CHECK_EXPLANATIONS } from '#cli/configurations/platform/supabase/explanations.ts';
import { readSupabaseProjectFile } from '#cli/configurations/platform/supabase/checks/project-file.ts';

import {
    DENO_LOCATION,
    DENO_CHECK_COMMAND,
    SUPABASE_CHECK_RULES,
    DENO_CHECK_FAILED_MESSAGE,
} from '#cli/config/configurations/supabase.ts';
import {
    runDenoFunction,
    normalizeDenoPath,
    listFunctionEntrypoints,
} from '#cli/configurations/platform/supabase/checks/deno/edge-functions.ts';

function parseDenoCheckError(session: Session, entrypoint: string, stderr: string): CheckFinding {
    const output = stripVTControlCharacters(stderr);
    const place = DENO_LOCATION.exec(output)?.groups;
    const file = place?.['file'] === undefined ? entrypoint : normalizeDenoPath(session.root, place['file']);
    const first = output.split('\n').find((line) => line.trim() !== '') ?? DENO_CHECK_FAILED_MESSAGE;
    return {
        file,
        line: Number(place?.['line'] ?? 1),
        rule: SUPABASE_CHECK_RULES.typeError,
        message: first.trim(),
    };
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
        if (result.code !== 0) findings.push(parseDenoCheckError(session, entrypoint.path, result.stderr));
    }
    return findings;
}

export const SUPABASE_DENO_CHECK_CHECKS: Readonly<Record<string, CheckCode>> = {
    'supabase/deno-check': { check: checkDenoCheck, explanations: DENO_CHECK_EXPLANATIONS },
};
