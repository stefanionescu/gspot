import { join } from 'node:path';
import { createRunCache } from '#cli/system/cache.ts';
import { runTsc } from '#cli/configurations/tsc/compiler.ts';
import { restoreCommandPaths } from '#cli/engine/results.ts';
import { createCheckCopy } from '#cli/engine/copies/files.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { runCheckTool } from '#cli/engine/run/tool-runs/tool.ts';
import { TYPESCRIPT_TAG } from '#cli/config/configurations/shared.ts';
import { readTsconfigProject } from '#cli/parsers/projects/tsconfig.ts';
import type { CheckCode, CheckResult, CheckSession } from '#cli/types/engine/run.ts';
import { CI_ENVIRONMENT, NEXT_TYPEGEN_COMMAND } from '#cli/config/configurations/nextjs.ts';

async function checkNextjsTsc(session: CheckSession, planned: PlannedCheck): Promise<CheckResult> {
    const started = performance.now();
    using scratchFolder = await createCheckCopy(session, planned);
    const root = scratchFolder.path;
    const scratchSession = { ...session, root, cache: createRunCache(root) };
    await runCheckTool(scratchSession, planned, NEXT_TYPEGEN_COMMAND, {
        cwd: join(root, planned.scope.path),
        env: CI_ENVIRONMENT,
        exitCodes: [],
    });
    const result = await runTsc(
        scratchSession,
        planned,
        root,
        readTsconfigProject(
            root,
            planned.scope.path,
            planned.files.filter((file) => file.tags.includes(TYPESCRIPT_TAG)).map((file) => file.path),
            scratchSession.cache,
        ),
    );
    result.duration = Math.round(performance.now() - started);
    return restoreCommandPaths(result, root, session.root);
}

export const NEXTJS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'nextjs/tsc': { run: checkNextjsTsc },
};
