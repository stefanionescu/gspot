import { posix } from 'node:path';
import { CheckStop } from '#cli/system/errors.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { SYNTAX_RULE } from '#cli/config/configurations/shared.ts';
import { parseToolOutput } from '#cli/parsers/formats/tool-output.ts';
import { denoLintOutputSchema } from '#cli/schemas/configurations.ts';
import type { CheckCode, CheckFinding, CheckSession } from '#cli/types/engine/run.ts';
import { DENO_LINT_NAME, DENO_LINT_COMMAND } from '#cli/config/configurations/supabase.ts';
import { formatOutputTail, assertToolFindings } from '#cli/engine/run/tool-runs/failures.ts';
import { readSupabaseProjectFile } from '#cli/configurations/platform/supabase/checks/project-file.ts';

import {
    runDenoFunction,
    normalizeDenoPath,
    listFunctionEntrypoints,
} from '#cli/configurations/platform/supabase/checks/deno/edge-functions.ts';

async function checkDenoLint(session: CheckSession, planned: PlannedCheck): Promise<CheckFinding[]> {
    const findings: CheckFinding[] = [];
    const parsed = readSupabaseProjectFile(session, planned);
    if (parsed !== undefined && 'error' in parsed) return [parsed.error];
    const entrypoints = listFunctionEntrypoints(planned, parsed?.value);
    for (const entrypoint of entrypoints) {
        const result = await runDenoFunction(session, planned, {
            command: DENO_LINT_COMMAND,
            entrypoint,
            target: posix.dirname(entrypoint.path),
        });
        if (result.code !== 0 && result.stdout.trim() === '')
            throw new CheckStop(
                'error',
                formatOutputTail(result, `deno lint stopped with exit ${String(result.code)} and no report.`),
            );
        const report = parseToolOutput(DENO_LINT_NAME, result.stdout, denoLintOutputSchema);
        const broken = report.errors.map((error) => ({
            file: normalizeDenoPath(session.root, error.file_path),
            line: 1,
            rule: SYNTAX_RULE,
            message: error.message,
        }));
        const found = report.diagnostics.map((reported) => ({
            file: normalizeDenoPath(session.root, reported.filename),
            line: reported.range.start.line,
            rule: reported.code,
            message: reported.message,
        }));
        findings.push(...assertToolFindings(result, [...broken, ...found], DENO_LINT_NAME));
    }
    return findings;
}

export const SUPABASE_DENO_LINT_CHECKS: Readonly<Record<string, CheckCode>> = {
    'supabase/deno-lint': { check: checkDenoLint },
};
