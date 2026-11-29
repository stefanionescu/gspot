import type { RuleExplanations } from '#cli/types/tools.ts';
import { KEYWORD_RULES } from '#cli/config/configurations/sql.ts';

export const KEYWORD_EXPLANATIONS = {
    [KEYWORD_RULES.case]: {
        description:
            'A keyword that SQLFluff does not read as one stands in upper case: `ANY`, `ALL`, `SOME`, `EXISTS`, `NOT`, `DISTINCT`, and `ARRAY` before a bracket, and the keywords of PL/pgSQL in a function body, such as `BEGIN`, `IF`, `INTO`, `PERFORM`, and `RETURN`.',
        why: 'SQLFluff reads the first group as function calls and does not read PL/pgSQL, so its keyword rule passes them in any case.',
        fix: 'Run `gspot check --fix`, which writes the keyword in upper case.',
        example: '`begin`, `if v_id is null then`, and `x = any (p_ids)` each report `keyword-case`.',
    },
    [KEYWORD_RULES.bracket]: {
        description:
            'One space stands between `ANY`, `ALL`, `SOME`, `EXISTS`, `NOT`, or `DISTINCT` and the bracket after it, and none between `ARRAY` and its bracket.',
        why: 'SQLFluff reads these keywords as function calls, so gspot drops its spacing findings on them and checks the space itself.',
        fix: 'Run `gspot check --fix`, which writes the space.',
        example: '`x = ANY(p_ids)` and `ARRAY (SELECT 1)` each report `keyword-bracket`.',
    },
    [KEYWORD_RULES.name]: {
        description:
            'A PL/pgSQL name, `NEW`, `OLD`, `FOUND`, `SQLERRM`, `SQLSTATE`, or a `TG_` name, stands in upper case or in lower case.',
        why: 'The Postgres manual writes these names in upper case and identifiers are lower case, so both read well, and a mix of the two does not.',
        fix: 'Run `gspot check --fix`, which writes the name in upper case.',
        example: '`New.id` and `Tg_Op` each report `special-name`.',
    },
    [KEYWORD_RULES.type]: {
        description: 'A built-in type in the declarations of a PL/pgSQL body stands in upper case.',
        why: 'SQLFluff does not read a DECLARE section, so its type rule never sees these types.',
        fix: 'Run `gspot check --fix`, which writes the type in upper case.',
        example: '`v_id uuid;` reports `type-case`.',
    },
} as const satisfies RuleExplanations;
