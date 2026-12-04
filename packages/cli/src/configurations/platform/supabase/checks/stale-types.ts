import { CheckStop } from '#cli/system/errors.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import type { CheckCode, CheckFinding, CheckSession } from '#cli/types/engine/run.ts';
import { SUPABASE_DATABASE_NOTE, SUPABASE_DATABASE_ERROR } from '#cli/config/configurations/supabase.ts';
import { checkGeneratorOutputs, GENERATOR_OUTPUT_EXPLANATIONS } from '#cli/configurations/generator-outputs.ts';

/**
Compare the types file with what the Supabase CLI generates from the local database. Without a running local stack,
`supabase gen types --local` fails with the stopped-database line, which leaves the check missing with how to start one.
*/
async function checkStaleTypes(session: CheckSession, planned: PlannedCheck): Promise<CheckFinding[]> {
    try {
        return await checkGeneratorOutputs(session, planned);
    } catch (error) {
        if (!(error instanceof CheckStop) || error.status !== 'error' || !SUPABASE_DATABASE_ERROR.test(error.message))
            throw error;
        throw new CheckStop('missing', SUPABASE_DATABASE_NOTE, { cause: error });
    }
}

export const SUPABASE_STALE_TYPES_CHECKS: Readonly<Record<string, CheckCode>> = {
    'supabase/stale-types': { check: checkStaleTypes, explanations: GENERATOR_OUTPUT_EXPLANATIONS },
};
