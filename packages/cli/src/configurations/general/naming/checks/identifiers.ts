import { getTable } from '#cli/settings/tables.ts';
import type { Session } from '#cli/types/tools.ts';
import { readTrackedText } from '#cli/system/files/reads.ts';
import { SQL_SYNTAX_HELP } from '#cli/config/configurations/naming.ts';
import type { CheckCode, PlannedCheck, CheckFinding } from '#cli/types/engine.ts';
import { readNamingSettings } from '#cli/configurations/general/naming/checks/settings.ts';
import { SYNTAX_RULE, POSTGRES_PARSER_DIALECTS } from '#cli/config/configurations/shared.ts';
import { validateIdentifier } from '#cli/configurations/general/naming/checks/validation.ts';
import { IDENTIFIER_EXPLANATIONS } from '#cli/configurations/general/naming/explanations.ts';
import { listNamedFiles, parseIdentifiers } from '#cli/configurations/general/naming/checks/source-names.ts';

async function checkIdentifiers(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const settings = readNamingSettings(session.settings, planned.scope);
    const findings: CheckFinding[] = [];
    for (const { file, language } of listNamedFiles(planned)) {
        const text = readTrackedText(session.cache, file.path);
        const { identifiers, error } = await parseIdentifiers(file, text, language, session);
        if (error !== undefined) {
            const isSql = language === 'sql';
            if (!isSql || POSTGRES_PARSER_DIALECTS.has(getTable(planned.scope.settings, 'sql').dialect))
                findings.push({
                    file: file.path,
                    line: error.line,
                    column: error.column,
                    rule: SYNTAX_RULE,
                    message: error.text,
                    ...(isSql && { help: SQL_SYNTAX_HELP }),
                });
            continue;
        }
        findings.push(
            ...identifiers.flatMap((identifier) =>
                validateIdentifier(identifier, { settings, isTestFile: settings.isTestFile(identifier.file) }),
            ),
        );
    }
    return findings;
}

export const NAMING_IDENTIFIERS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'naming/identifiers': { check: checkIdentifiers, explanations: IDENTIFIER_EXPLANATIONS },
};
