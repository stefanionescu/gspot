import type { Session } from '#cli/types/tools.ts';
import { joinScope } from '#cli/repository/scopes.ts';
import { findText } from '#cli/system/files/reads.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { listMatchingLines } from '#cli/system/text/positions.ts';
import type { CheckCode, CheckFinding } from '#cli/types/engine/run.ts';

import {
    VERIFY_JWT_OFF,
    VERIFY_JWT_MESSAGE,
    SUPABASE_CHECK_RULES,
    SUPABASE_PROJECT_FILE,
} from '#cli/config/configurations/supabase.ts';

function checkVerifyJwt(session: Session, planned: PlannedCheck): CheckFinding[] {
    const file = joinScope(planned.scope.path, SUPABASE_PROJECT_FILE);
    return listMatchingLines(findText(session.cache, file) ?? '', (text) => VERIFY_JWT_OFF.test(text)).map((line) => ({
        file,
        line,
        rule: SUPABASE_CHECK_RULES.verifyJwt,
        message: VERIFY_JWT_MESSAGE,
    }));
}

export const SUPABASE_VERIFY_JWT_CHECKS: Readonly<Record<string, CheckCode>> = {
    'supabase/verify-jwt': { check: checkVerifyJwt },
};
