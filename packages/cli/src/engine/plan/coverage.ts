import { getTable } from '#cli/settings/tables.ts';
import type { ScopeCheck } from '#cli/types/tools.ts';
import { COVERAGE_DIMENSIONS } from '#cli/config/engine.ts';

/**
Select the command of a check: the manifest command, which drops its coverage arguments when every coverage minimum that
it names is 0.
*/
export function selectCheckCommand(
    scopeCheck: Pick<ScopeCheck, 'check' | 'scope' | 'configuration'>,
): string[] | undefined {
    const manifestCommand = scopeCheck.check.command;
    const coverageArguments = scopeCheck.check.coverage_arguments;
    if (
        manifestCommand === undefined ||
        scopeCheck.configuration === undefined ||
        !hasCoverageArguments(manifestCommand, coverageArguments) ||
        COVERAGE_DIMENSIONS.some(
            (name) =>
                manifestCommand.some((word) => word.includes(`{setting:coverage.${name}}`)) &&
                getTable(scopeCheck.scope.settings, 'coverage')[name] > 0,
        )
    )
        return manifestCommand;
    return manifestCommand.filter((argument) => !hasCoverageArguments([argument], coverageArguments));
}

export function hasCoverageArguments(
    command: readonly string[] | undefined,
    coverageArguments: readonly string[] | undefined,
): boolean {
    return (
        command?.some(
            (word) =>
                coverageArguments?.some((argument) => word === argument || word.startsWith(`${argument}=`)) === true,
        ) === true
    );
}
