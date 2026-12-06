import { getLimit } from '#cli/settings/tables.ts';
import type { PlannedCheck } from '#cli/types/engine.ts';
import { SIZE_LIMITS } from '#cli/config/configurations/shared.ts';

/**
List a finding for each size limit that a file or a function passes, with a message that names the setting of the
limit for the language.
*/
export function listLimitFindings(
    planned: PlannedCheck,
    language: string,
    { name, counts }: { name: string; counts: Partial<Record<(typeof SIZE_LIMITS)[number]['limit'], number>> },
): Array<{ rule: string; message: string }> {
    return SIZE_LIMITS.flatMap(({ limit, rule, noun }) => {
        const count = counts[limit];
        if (count === undefined) return [];
        const maximum = getLimit(planned.scope.settings, limit, language);
        return count <= maximum
            ? []
            : [
                  {
                      rule,
                      message: `${name} has ${String(count)} ${noun}, over the limit of ${String(maximum)} in limits.${language}.${limit}.`,
                  },
              ];
    });
}
