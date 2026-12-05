import type { Session } from '#cli/types/tools.ts';
import { AGENTS_FILE } from '#cli/config/parsers/formats.ts';
import type { CheckCode, PlannedCheck, CheckFinding } from '#cli/types/engine.ts';
import { NESTED_AGENTS_RULE, NESTED_AGENTS_MESSAGE } from '#cli/config/configurations/general.ts';

function checkNestedAgentsFiles(_session: Session, planned: PlannedCheck): CheckFinding[] {
    return planned.files
        .filter(({ path }) => path !== AGENTS_FILE)
        .map(({ path }) => ({ file: path, line: 1, rule: NESTED_AGENTS_RULE, message: NESTED_AGENTS_MESSAGE }));
}

export const AGENTS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'agents/nested-files': { check: checkNestedAgentsFiles },
};
