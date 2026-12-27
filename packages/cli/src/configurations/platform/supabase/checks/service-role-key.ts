import { getTable } from '#cli/settings/tables.ts';
import type { Session } from '#cli/types/tools.ts';
import { readTrackedText } from '#cli/system/files/reads.ts';
import { buildPathMatcher, escapeGlobLiteral } from '#cli/system/patterns.ts';
import type { CheckCode, PlannedCheck, CheckFinding } from '#cli/types/engine.ts';

import {
    SUPABASE_CHECK_RULES,
    SERVICE_ROLE_KEY_NAMES,
    SERVICE_ROLE_KEY_MESSAGE,
} from '#cli/config/configurations/supabase.ts';

function checkServiceRoleKey(session: Session, planned: PlannedCheck): CheckFinding[] {
    const folder = getTable(planned.scope.settings, 'supabase').functions_folder;
    const tests = planned.scope.settings.test_files;
    const escapedFolder = escapeGlobLiteral(folder);
    const isAllowed = buildPathMatcher([`${escapedFolder}/**`, ...tests]);
    const files = planned.files.filter((file) => !isAllowed(file.path));
    return files.flatMap((file) =>
        readTrackedText(session.cache, file.path)
            .split('\n')
            .flatMap((text, index) => (SERVICE_ROLE_KEY_NAMES.some((name) => text.includes(name)) ? [index + 1] : []))
            .map((line) => ({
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
