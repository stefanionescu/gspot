import { getLimit } from '#cli/settings/tables.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { FUNCTION_SIZE_LIMITS } from '#cli/config/configurations/shared.ts';

/**
List the rule and the message of each count of a function that is over its limit in the settings of the scope.
*/
export function listLimitFindings(
    planned: PlannedCheck,
    language: string,
    { name, counts }: { name: string; counts: Partial<Record<(typeof FUNCTION_SIZE_LIMITS)[number]['limit'], number>> },
): Array<{ rule: string; message: string }> {
    return FUNCTION_SIZE_LIMITS.flatMap(({ limit, rule, noun }) => {
        const count = counts[limit];
        if (count === undefined) return [];
        const maximum = getLimit(planned.scope.settings, limit, language);
        return count <= maximum
            ? []
            : [{ rule, message: `${name} has ${String(count)} ${noun}, over the limit of ${String(maximum)}.` }];
    });
}
