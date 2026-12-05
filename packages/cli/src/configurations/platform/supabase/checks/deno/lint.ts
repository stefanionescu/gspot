import { posix } from 'node:path';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { buildSyntaxFinding } from '#cli/configurations/syntax.ts';
import { parseToolOutput } from '#cli/parsers/formats/tool-output.ts';
import { denoLintOutputSchema } from '#cli/schemas/configurations.ts';
import { assertToolFindings } from '#cli/engine/run/tool-runs/failures.ts';
import type { CheckCode, CheckFinding, CheckSession } from '#cli/types/engine/run.ts';
import { DENO_LINT_NAME, DENO_LINT_COMMAND } from '#cli/config/configurations/supabase.ts';
import { readSupabaseProjectFile } from '#cli/configurations/platform/supabase/checks/project-file.ts';

import {
    runDenoFunction,
    normalizeDenoPath,
    listFunctionEntrypoints,
} from '#cli/configurations/platform/supabase/checks/deno/edge-functions.ts';

function parseDenoLintFindings(root: string, stdout: string): CheckFinding[] {
    const report = parseToolOutput(DENO_LINT_NAME, stdout, denoLintOutputSchema);
    const broken = report.errors.map((error) =>
        buildSyntaxFinding(normalizeDenoPath(root, error.file_path), { line: 1, text: error.message }),
    );
    const found = report.diagnostics.map((reported) => ({
        file: normalizeDenoPath(root, reported.filename),
        line: reported.range.start.line,
        rule: reported.code,
        message: reported.message,
    }));
    return [...broken, ...found];
}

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
        // An error that stops deno lint before it lints exits nonzero with its text on stderr and no report.
        const isReported = result.code === 0 || result.stdout.trim() !== '';
        const found = isReported ? parseDenoLintFindings(session.root, result.stdout) : [];
        findings.push(...assertToolFindings(result, found, DENO_LINT_NAME));
    }
    return findings;
}

export const SUPABASE_DENO_LINT_CHECKS: Readonly<Record<string, CheckCode>> = {
    'supabase/deno-lint': { check: checkDenoLint },
};
