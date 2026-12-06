import type { Session } from '#cli/types/tools.ts';
import { parseTomlSyntax } from '#cli/parsers/formats/toml/syntax.ts';
import { decodeCachedText, readOptionalBytes } from '#cli/system/files/reads.ts';
import type { CheckCode, PlannedCheck, CheckFinding } from '#cli/types/engine.ts';
import { readSupabaseProjectFile } from '#cli/configurations/platform/supabase/checks/project-file.ts';

import {
    VERIFY_JWT_KEY,
    VERIFY_JWT_MESSAGE,
    SUPABASE_CHECK_RULES,
    SUPABASE_PROJECT_FILE,
} from '#cli/config/configurations/supabase.ts';

function checkVerifyJwt(session: Session, planned: PlannedCheck): CheckFinding[] {
    const file = planned.scope.path === '' ? SUPABASE_PROJECT_FILE : `${planned.scope.path}/${SUPABASE_PROJECT_FILE}`;
    const bytes = readOptionalBytes(session.cache, file, file);
    const text = bytes === undefined ? undefined : decodeCachedText(session.cache, bytes, file);
    const parsed = readSupabaseProjectFile(session, planned);
    if (text === undefined || parsed === undefined) return [];
    if ('error' in parsed) return [parsed.error];
    const { pathNodes, comments } = parseTomlSyntax(text, parsed.value);
    const explained = new Set(
        comments.filter((comment) => comment.raw.slice(1).trim() !== '').map((comment) => comment.loc.start.line),
    );
    return pathNodes.flatMap((pathNode) => {
        if (pathNode.kind !== 'key' || pathNode.path.at(-1) !== VERIFY_JWT_KEY) return [];
        const { value, loc } = pathNode.node;
        // Only a Boolean node holds the value false.
        if (!('value' in value) || value.value !== false || explained.has(loc.end.line)) return [];
        return [{ file, line: loc.start.line, rule: SUPABASE_CHECK_RULES.verifyJwt, message: VERIFY_JWT_MESSAGE }];
    });
}

export const SUPABASE_VERIFY_JWT_CHECKS: Readonly<Record<string, CheckCode>> = {
    'supabase/verify-jwt': { check: checkVerifyJwt },
};
