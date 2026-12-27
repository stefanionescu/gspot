import { join } from 'node:path';
import { convertToPosixPath } from '#cli/system/paths.ts';
import { runCheckTool } from '#cli/engine/run/tool-runs/tool.ts';
import { svelteFindingSchema } from '#cli/schemas/configurations.ts';
import { parseToolOutput } from '#cli/parsers/formats/tool-output.ts';
import { createTemporaryFolder } from '#cli/system/files/temporary.ts';
import { readTsconfigProject } from '#cli/parsers/projects/tsconfig.ts';
import { assertToolFindings } from '#cli/engine/run/tool-runs/failures.ts';
import type { CheckCode, CheckFinding, CheckSession, PlannedCheck } from '#cli/types/engine.ts';
import { isTypeScriptFile, writeScopeTsconfig } from '#cli/configurations/tsc/scope-tsconfig.ts';

import {
    FINDING_LINE,
    SVELTE_CHECK_RULE,
    SVELTE_CHECK_COMMAND,
    SVELTE_TSCONFIG_FLAG,
} from '#cli/config/configurations/framework.ts';

function parseSvelteCheckFindings(planned: PlannedCheck, stdout: string): CheckFinding[] {
    return stdout.split('\n').flatMap((line): CheckFinding[] => {
        const text = FINDING_LINE.exec(line)?.groups?.['message'];
        if (text === undefined) return [];
        const reported = parseToolOutput(SVELTE_CHECK_RULE, text, svelteFindingSchema);
        const rule = typeof reported.code === 'number' ? `TS${String(reported.code)}` : reported.code;
        const reportedPath = convertToPosixPath(reported.filename);
        return [
            {
                file: planned.scope.path === '' ? reportedPath : `${planned.scope.path}/${reportedPath}`,
                line: reported.start.line + 1,
                column: reported.start.character + 1,
                rule: rule ?? SVELTE_CHECK_RULE,
                message: reported.message,
            },
        ];
    });
}

async function checkSvelteCheck(session: CheckSession, planned: PlannedCheck): Promise<CheckFinding[]> {
    using runtime = createTemporaryFolder();
    const project = readTsconfigProject(
        session.root,
        planned.scope.path,
        // In a project with only JavaScript components, a declaration can reveal that a parent tsconfig
        // leaves the SvelteKit scope out.
        planned.files.filter((file) => isTypeScriptFile(file)).map(({ path }) => path),
        session.cache,
    );
    const target = writeScopeTsconfig(session, planned.scope, runtime.path, project);
    const command = [...SVELTE_CHECK_COMMAND, SVELTE_TSCONFIG_FLAG, target];
    const result = await runCheckTool(session, planned, command, {
        cwd: join(session.root, planned.scope.path),
    });
    const findings = parseSvelteCheckFindings(planned, result.stdout);
    return assertToolFindings(result, findings, 'svelte-check');
}

export const SVELTE_CHECKS: Readonly<Record<string, CheckCode>> = {
    'svelte/svelte-check': { check: checkSvelteCheck },
};
