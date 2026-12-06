import type { Session } from '#cli/types/tools.ts';
import type { Parsed } from '#cli/types/parsers.ts';
import { parseCheckedFile } from '#cli/configurations/syntax.ts';
import { parseTomlFile } from '#cli/parsers/formats/toml/parse.ts';
import type { CheckFinding, PlannedCheck } from '#cli/types/engine.ts';
import { supabaseProjectFileSchema } from '#cli/schemas/configurations.ts';
import { SUPABASE_PROJECT_FILE } from '#cli/config/configurations/supabase.ts';
import { decodeCachedText, readOptionalBytes } from '#cli/system/files/reads.ts';
import type { SupabaseProjectFile } from '#cli/types/configurations/platform.ts';

export function readSupabaseProjectFile(
    session: Session,
    planned: PlannedCheck,
): Parsed<SupabaseProjectFile, CheckFinding> | undefined {
    const local = planned.scope.path === '' ? SUPABASE_PROJECT_FILE : `${planned.scope.path}/${SUPABASE_PROJECT_FILE}`;
    const bytes = readOptionalBytes(session.cache, local, local);
    const text = bytes === undefined ? undefined : decodeCachedText(session.cache, bytes, local);
    return text === undefined
        ? undefined
        : parseCheckedFile(local, () => parseTomlFile(local, text, supabaseProjectFileSchema));
}
