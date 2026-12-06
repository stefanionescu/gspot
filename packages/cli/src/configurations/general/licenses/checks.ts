import semver from 'semver';
import { join, posix } from 'node:path';
import { CheckStop } from '#cli/system/errors.ts';
import { getTable } from '#cli/settings/tables.ts';
import { GSPOT_FOLDER } from '#cli/config/system.ts';
import type { TomlSyntax } from '#cli/types/parsers.ts';
import { listCheckedFiles } from '#cli/engine/plan/files.ts';
import { findSettingLine } from '#cli/settings/toml/text.ts';
import { readTrackedText } from '#cli/system/files/reads.ts';
import { SETTINGS_FILE } from '#cli/config/repository/files.ts';
import { runCheckTool } from '#cli/engine/run/tool-runs/tool.ts';
import { parseTomlSyntax } from '#cli/parsers/formats/toml/syntax.ts';
import { PYTHON_NAME_SEPARATORS } from '#cli/config/parsers/projects.ts';
import { parseOsvScannerPackages } from '#cli/engine/outputs/osv-scanner.ts';
import type { LockedPackage, AllowedPackage } from '#cli/types/configurations/general.ts';
import { buildPathMatcher, buildIgnoreMatcher, buildFilenameMatcher } from '#cli/system/patterns.ts';
import type { CheckCode, PlannedCheck, CheckFinding, CheckSession, ShippedPlannedCheck } from '#cli/types/engine.ts';

import {
    ANY_VERSION,
    LICENSE_RULES,
    OSV_FINDINGS_CODE,
    OSV_LICENSES_FLAG,
    OSV_LOCKFILE_FLAG,
    EMPTY_SCAN_MESSAGE,
    OSV_LICENSE_COMMAND,
    OSV_PYTHON_ECOSYSTEM,
    LICENSE_EXPLANATIONS,
} from '#cli/config/configurations/general.ts';

async function readLockedPackages(session: CheckSession, planned: PlannedCheck): Promise<LockedPackage[]> {
    const { allowed } = getTable(planned.scope.settings, 'licenses');
    const lockfiles = listCheckedFiles(planned).filter(
        ({ path }) => !(path === GSPOT_FOLDER || path.startsWith(`${GSPOT_FOLDER}/`)),
    );
    const cwd = join(session.root, planned.scope.path);
    const result = await runCheckTool(
        session,
        planned,
        [
            ...OSV_LICENSE_COMMAND,
            `${OSV_LICENSES_FLAG}=${allowed.join(',')}`,
            ...lockfiles.map(({ path }) => OSV_LOCKFILE_FLAG + posix.relative(planned.scope.path, path)),
        ],
        { cwd, exitCodes: [OSV_FINDINGS_CODE] },
    );
    return parseOsvScannerPackages(result.stdout, session.cache, { root: session.root, cwd }).map(
        ({ file, line, package: locked, license_violations: licenses }) => ({
            file,
            line,
            name:
                locked.ecosystem === OSV_PYTHON_ECOSYSTEM
                    ? locked.name.toLowerCase().replaceAll(PYTHON_NAME_SEPARATORS, '-')
                    : locked.name,
            version: locked.version,
            isPython: locked.ecosystem === OSV_PYTHON_ECOSYSTEM,
            licenses,
        }),
    );
}

/**
Report each ignore that names this check and whose paths cover neither a lockfile nor gspot.toml. The check reports
at no other file, so such an ignore hides nothing.
*/
function listUnmatchedIgnoreFindings(
    session: CheckSession,
    planned: Pick<ShippedPlannedCheck, 'check' | 'configuration'>,
    syntax: TomlSyntax,
): CheckFinding[] {
    const isLockfile = buildFilenameMatcher(planned.configuration.files.filenames);
    const reported = [
        SETTINGS_FILE,
        ...session.repository.files.map(({ path }) => path).filter((path) => isLockfile(path)),
    ];
    return session.settings.ignore.flatMap((ignore, index) => {
        if (ignore.check !== planned.check.id || ignore.paths === undefined) return [];
        const isIgnored = buildIgnoreMatcher(ignore.paths);
        if (reported.some((path) => isIgnored(path))) return [];
        return [
            {
                file: SETTINGS_FILE,
                line: findSettingLine(syntax, ['ignore', index]),
                rule: LICENSE_RULES.unmatchedIgnore,
                message: `The ignore for ${planned.check.id} with paths ${ignore.paths.join(', ')} covers no lockfile, so it ignores nothing. The check reports each package in its lockfile. Name the lockfile in paths, or remove the record.`,
            },
        ];
    });
}

function isPackageAllowed(record: AllowedPackage, { name, version, isPython }: LockedPackage): boolean {
    const pattern = isPython ? record.name.toLowerCase().replaceAll(PYTHON_NAME_SEPARATORS, '-') : record.name;
    if (!buildPathMatcher([pattern])(name)) return false;
    if ([ANY_VERSION, version].includes(record.version)) return true;
    return (
        semver.valid(version) !== null &&
        semver.validRange(record.version) !== null &&
        semver.satisfies(version, record.version, { includePrerelease: true })
    );
}

async function checkAllowed(session: CheckSession, planned: PlannedCheck): Promise<CheckFinding[]> {
    if (planned.configuration === undefined)
        throw new Error(`${planned.check.id} has check code but no configuration.`);
    const packages = await readLockedPackages(session, planned);
    if (packages.length === 0) throw new CheckStop('missing', EMPTY_SCAN_MESSAGE, { missing: 'environment' });
    const { allowed_package: records } = getTable(planned.scope.settings, 'licenses');
    const disallowed = packages
        .filter((locked) => locked.licenses.length > 0)
        .filter((locked) => records.every((record) => !isPackageAllowed(record, locked)))
        .map(({ file, line, name, version, licenses }) => ({
            file,
            line,
            rule: LICENSE_RULES.disallowedLicense,
            message: `${name}@${version} uses ${licenses.join(' or ')}, which is not allowed.`,
        }));
    const syntax = parseTomlSyntax(readTrackedText(session.cache, SETTINGS_FILE), session.settings.written);
    const unused = records.flatMap((record, index) =>
        packages.some((locked) => isPackageAllowed(record, locked))
            ? []
            : [
                  {
                      file: SETTINGS_FILE,
                      line: findSettingLine(syntax, ['licenses', 'allowed_package', index]),
                      rule: LICENSE_RULES.unusedRecord,
                      message: `${record.name}@${record.version} matches no locked project dependency. Remove the \`[[licenses.allowed_package]]\` record or correct its name or version.`,
                  },
              ],
    );
    const shipped = { check: planned.check, configuration: planned.configuration };
    return [...disallowed, ...unused, ...listUnmatchedIgnoreFindings(session, shipped, syntax)];
}

export const LICENSES_CHECKS: Readonly<Record<string, CheckCode>> = {
    'licenses/allowed': { check: checkAllowed, explanations: LICENSE_EXPLANATIONS },
};
