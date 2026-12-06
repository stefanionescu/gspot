import { join } from 'node:path';
import { getTable } from '#cli/settings/tables.ts';
import { CONFIG_FLAG } from '#cli/config/tools/programs.ts';
import { getConfigTarget } from '#cli/manifests/configs.ts';
import { listLocalRuleConfigs } from '#cli/engine/plan/skips.ts';
import { SEMGREP_TOOL } from '#cli/config/configurations/general.ts';
import { runCommandCheck } from '#cli/engine/run/tool-runs/check.ts';
import type { CheckCode, CheckResult, PlannedCheck, CheckSession } from '#cli/types/engine.ts';

function listSemgrepRuleFiles(session: CheckSession, planned: PlannedCheck): string[] {
    const { scope } = planned;
    const configs = session.generation.buildConfigs(session);
    const ruleFiles = listLocalRuleConfigs(scope, session.settings.level, SEMGREP_TOOL).map((file) =>
        getConfigTarget(scope.path, file, configs),
    );
    return [...new Set([...ruleFiles, ...getTable(scope.settings, 'security').semgrep_rules])];
}

async function checkSemgrep(session: CheckSession, planned: PlannedCheck): Promise<CheckResult> {
    if (planned.check.command === undefined) throw new Error(`${planned.check.id} has check code but no command.`);
    const rules = listSemgrepRuleFiles(session, planned);
    return runCommandCheck(session, planned, {
        command: [...planned.check.command, ...rules.flatMap((path) => [CONFIG_FLAG, join(session.root, path)])],
    });
}

export const SECURITY_CHECKS: Readonly<Record<string, CheckCode>> = {
    'security/semgrep': { run: checkSemgrep },
};
