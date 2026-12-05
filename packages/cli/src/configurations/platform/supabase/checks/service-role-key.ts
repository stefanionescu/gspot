import { getTable } from '#cli/settings/tables.ts';
import type { Session } from '#cli/types/tools.ts';
import { readText } from '#cli/system/files/reads.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { listMatchingLines } from '#cli/system/text/positions.ts';
import { escapeGlob, buildPathMatcher } from '#cli/system/patterns.ts';
import type { CheckCode, CheckFinding } from '#cli/types/engine/run.ts';

import {
    SUPABASE_CHECK_RULES,
    SERVICE_ROLE_KEY_NAMES,
    SERVICE_ROLE_KEY_MESSAGE,
} from '#cli/config/configurations/supabase.ts';

function checkServiceRoleKey(session: Session, planned: PlannedCheck): CheckFinding[] {
    const folder = getTable(planned.scope.settings, 'supabase').functions_folder;
    const tests = planned.scope.settings.test_files;
    const isAllowed = buildPathMatcher([`${escapeGlob(folder)}/**`, ...tests]);
    const files = planned.files.filter((file) => !isAllowed(file.path));
    return files.flatMap((file) =>
        listMatchingLines(readText(session.cache, file.path), (text) =>
            SERVICE_ROLE_KEY_NAMES.some((name) => text.includes(name)),
        ).map((line) => ({
            file: file.path,
            line,
            rule: SUPABASE_CHECK_RULES.serviceRoleKey,
            message: SERVICE_ROLE_KEY_MESSAGE,
        })),
    );
}

export const SERVICE_ROLE_KEY_CHECKS: Readonly<Record<string, CheckCode>> = {
    'supabase/service-role-key': { check: checkServiceRoleKey },
};
