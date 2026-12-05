import { getLimit } from '#cli/settings/tables.ts';
import type { Session } from '#cli/types/tools.ts';
import type { GrammarName } from '#cli/types/parsers.ts';
import { listCheckedFiles } from '#cli/engine/plan/files.ts';
import { readTrackedText } from '#cli/system/files/reads.ts';
import { detectGrammar } from '#cli/parsers/code/grammars.ts';
import { COMPONENT_EXTENSION } from '#cli/config/parsers/code.ts';
import { countFileCodeLines } from '#cli/parsers/code/comments.ts';
import { FILE_LINES_RULE } from '#cli/config/configurations/structure.ts';
import type { CheckCode, PlannedCheck, CheckFinding } from '#cli/types/engine.ts';

async function checkLongFiles(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const sources = listCheckedFiles(planned).flatMap((file) => {
        const detected = file.tags.includes('sql') ? 'sql' : detectGrammar(file);
        // A component takes the TypeScript limit, which the ESLint limit rules apply to the rest of its code.
        const language: GrammarName | 'sql' | undefined = COMPONENT_EXTENSION.test(file.path) ? 'typescript' : detected;
        return language === undefined
            ? []
            : [{ file, language, limit: getLimit(planned.scope.settings, 'max_file_lines', language) }];
    });
    const findings = await Promise.all(
        sources.map(async ({ file, language, limit }) => {
            const count = await countFileCodeLines(file, readTrackedText(session.cache, file.path), language, session);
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
