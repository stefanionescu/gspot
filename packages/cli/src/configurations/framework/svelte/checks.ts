import { sep, join } from 'node:path';
import { getExtension } from '#cli/system/paths.ts';
import { DECLARATION_EXTENSIONS } from '#cli/config/system.ts';
import { runCheckTool } from '#cli/engine/run/tool-runs/tool.ts';
import { svelteFindingSchema } from '#cli/schemas/configurations.ts';
import { TYPESCRIPT_TAG } from '#cli/config/configurations/shared.ts';
import { parseToolOutput } from '#cli/parsers/formats/tool-output.ts';
import { createTemporaryFolder } from '#cli/system/files/temporary.ts';
import { readTsconfigProject } from '#cli/parsers/projects/tsconfig.ts';
import { assertToolFindings } from '#cli/engine/run/tool-runs/failures.ts';
import { writeScopeTsconfig } from '#cli/configurations/tsc/scope-tsconfig.ts';
import type { CheckCode, CheckFinding, CheckSession, PlannedCheck } from '#cli/types/engine.ts';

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
        const reportedPath = sep === '/' ? reported.filename : reported.filename.split(sep).join('/');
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
        // Components carry no `typescript` tag, so in a SvelteKit scope of JavaScript components only a declaration
        // file, such as src/app.d.ts, shows that a parent tsconfig leaves the scope out. svelte-check then checks the
        // components, not the files of that parent tsconfig.
        planned.files
            .filter(
                (file) =>
                    file.tags.includes(TYPESCRIPT_TAG) || DECLARATION_EXTENSIONS.includes(getExtension(file.path)),
            )
            .map((file) => file.path),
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
