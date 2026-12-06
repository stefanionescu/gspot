import type { Session } from '#cli/types/tools.ts';
import { UNQUOTED_ARGUMENT } from '#cli/config/system.ts';
import type { Configuration } from '#cli/types/manifests.ts';
import { stripIgnoredFiles } from '#cli/engine/plan/files.ts';
import { SETTINGS_FILE } from '#cli/config/repository/files.ts';
import { GSPOT_RULES } from '#cli/config/configurations/gspot.ts';
import { listDetectedAdditions } from '#cli/repository/detection/proposals.ts';
import type { CheckCode, PlannedCheck, CheckFinding } from '#cli/types/engine.ts';

/**
Report the configurations that the files suggest. A file that an ignore with paths and no rule covers is no evidence,
because no check reads it. The dependency files at those paths go too, because detection reads a dependency file
whether or not its file is among the files.
*/
function checkDetectedConfigurations(session: Session, planned: PlannedCheck): CheckFinding[] {
    const { files } = stripIgnoredFiles(session.repository.files, planned.check, planned.scope);
    const dependencyFiles = stripIgnoredFiles(session.repository.dependencyFiles, planned.check, planned.scope).files;
    const repository = { ...session.repository, files, dependencyFiles };
    return listDetectedAdditions({ ...session, repository }).flatMap(({ scopePath, evidence }) => {
        let scopeArgument = '';
        if (scopePath !== '') {
            const quotedScope = UNQUOTED_ARGUMENT.test(scopePath)
                ? scopePath
                : `'${scopePath.replaceAll("'", "'\"'\"'")}'`;
            scopeArgument = ` --scope ${quotedScope}`;
        }
        return evidence.map(({ configuration, evidence: found }) => ({
            file: SETTINGS_FILE,
            line: 1,
            rule: GSPOT_RULES.detectedConfiguration,
            message: `${formatDetectedConfiguration(configuration)} (${found}). Run gspot add ${configuration.name}${scopeArgument}, or gspot remove ${configuration.name}${scopeArgument} --reason "<why>".`,
        }));
    });
}

export function formatDetectedConfiguration({ name, checks }: Configuration): string {
    if (checks.length > 0) return `No check reads ${name}`;
    return `${name} changes the lint rules for this code`;
}

export const DETECTED_CONFIGURATIONS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'gspot/detected-configurations': { check: checkDetectedConfigurations },
};
