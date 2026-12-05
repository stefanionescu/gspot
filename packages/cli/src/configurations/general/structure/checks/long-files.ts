import { getLimit } from '#cli/settings/tables.ts';
import type { Session } from '#cli/types/tools.ts';
import { readText } from '#cli/system/files/reads.ts';
import { listCheckedFiles } from '#cli/engine/plan/files.ts';
import { detectGrammar } from '#cli/parsers/code/grammars.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { COMPONENT_EXTENSION } from '#cli/config/parsers/code.ts';
import { countFileCodeLines } from '#cli/parsers/code/comments.ts';
import type { CheckCode, CheckFinding } from '#cli/types/engine/run.ts';
import { FILE_LINES_RULE } from '#cli/config/configurations/structure.ts';

async function checkLongFiles(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const sources = listCheckedFiles(session.scopes, planned).flatMap((file) => {
        const detected = file.tags.includes('sql') ? 'sql' : detectGrammar(file);
        // A component takes the TypeScript limit, which the ESLint limit rules apply to the rest of its code.
        const language = COMPONENT_EXTENSION.test(file.path) ? 'typescript' : detected;
        return language === undefined
            ? []
            : [{ file, language, limit: getLimit(planned.scope.settings, 'max_file_lines', language) }];
    });
    const findings = await Promise.all(
        sources.map(async ({ file, language, limit }) => {
            const count = await countFileCodeLines(file, readText(session.cache, file.path), language, session);
            return count <= limit
                ? []
                : [
                      {
                          file: file.path,
                          line: 1,
                          rule: FILE_LINES_RULE,
                          message: `This file has ${String(count)} code lines, over the limit of ${String(limit)} in limits.${language}.max_file_lines.`,
                      },
                  ];
        }),
    );
    return findings.flat();
}

export const STRUCTURE_LONG_FILES_CHECKS: Readonly<Record<string, CheckCode>> = {
    'structure/long-files': { check: checkLongFiles },
};
