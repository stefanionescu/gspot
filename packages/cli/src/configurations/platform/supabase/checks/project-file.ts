import type { Session } from '#cli/types/tools.ts';
import type { Parsed } from '#cli/types/parsers.ts';
import { joinScope } from '#cli/repository/scopes.ts';
import { findText } from '#cli/system/files/reads.ts';
import type { CheckFinding } from '#cli/types/engine/run.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { parseCheckedFile } from '#cli/configurations/syntax.ts';
import { parseTomlFile } from '#cli/parsers/formats/toml/parse.ts';
import { supabaseProjectFileSchema } from '#cli/schemas/configurations.ts';
import { SUPABASE_PROJECT_FILE } from '#cli/config/configurations/supabase.ts';
import type { SupabaseProjectFile } from '#cli/types/configurations/platform.ts';

export function readSupabaseProjectFile(
    session: Session,
    planned: PlannedCheck,
): Parsed<SupabaseProjectFile, CheckFinding> | undefined {
    const local = joinScope(planned.scope.path, SUPABASE_PROJECT_FILE);
    const text = findText(session.cache, local);
    return text === undefined
        ? undefined
        : parseCheckedFile(local, () => parseTomlFile(local, text, supabaseProjectFileSchema));
}
