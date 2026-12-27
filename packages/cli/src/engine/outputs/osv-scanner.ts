import { join } from 'node:path';
import type { RunCache } from '#cli/types/system.ts';
import type { ToolFolders } from '#cli/types/tools.ts';
import { convertToPosixPath } from '#cli/system/paths.ts';
import { osvScannerReportSchema } from '#cli/schemas/engine.ts';
import { buildRootRelativePath } from '#cli/engine/outputs/paths.ts';
import { parseToolOutput } from '#cli/parsers/formats/tool-output.ts';
import { PYTHON_NAME_SEPARATORS } from '#cli/config/parsers/projects.ts';
import { findLockedPackageLine } from '#cli/parsers/projects/lockfiles.ts';
import type { Finding, OsvPackage, ToolOutput } from '#cli/types/engine.ts';
import { decodeCachedText, readOptionalBytes } from '#cli/system/files/reads.ts';

/**
List the advisory IDs of each vulnerability of a package. OSV-Scanner groups the IDs that name one vulnerability, such
as a PYSEC ID and its GHSA alias. An advisory outside every group is its own vulnerability.
*/
function listAdvisoryGroups({ groups, vulnerabilities }: OsvPackage): Array<[string, ...string[]]> {
    const grouped = new Set(groups.flatMap(({ ids }) => ids));
    return [
        ...groups.map(({ ids }) => ids),
        ...vulnerabilities.filter(({ id }) => !grouped.has(id)).map(({ id }): [string] => [id]),
    ];
}

function formatVulnerability(reported: OsvPackage, [rule, ...aliases]: [string, ...string[]]): string {
    const { name, version } = reported.package;
    const ids = new Set([rule, ...aliases]);
    const advisories = reported.vulnerabilities.filter(({ id }) => ids.has(id));
    const summary = advisories.find((advisory) => advisory.summary !== undefined)?.summary ?? `Advisory ${rule}`;
    const fixed = new Set(
        advisories
            .flatMap(({ affected }) => affected)
            .filter(
                (affected) =>
                    (affected.package?.name ?? '').toLowerCase().replaceAll(PYTHON_NAME_SEPARATORS, '-') ===
                    name.toLowerCase().replaceAll(PYTHON_NAME_SEPARATORS, '-'),
            )
            .flatMap(({ ranges }) => ranges.flatMap(({ events }) => events.flatMap((event) => event.fixed ?? []))),
    );
    return [
        `${name}@${version}: ${summary.replace(/\.$/u, '')}.`,
        ...(aliases.length > 0 ? [`Also listed as ${aliases.join(', ')}.`] : []),
        fixed.size === 0 ? 'The advisory names no fixed version.' : `Fixed in ${[...fixed].join(', ')}.`,
    ].join(' ');
}

/**
Read the JSON report of OSV-Scanner. Each package carries the path of its lockfile from the root, and its line in that
lockfile. A lockfile is read through the source, and may link to any file inside the root.
*/
export function parseOsvScannerPackages(stdout: string, source: string | RunCache, folders: ToolFolders): OsvPackage[] {
    const { results } = parseToolOutput('OSV-Scanner', stdout, osvScannerReportSchema);
    const posixRoot = convertToPosixPath(folders.root);
    return results.flatMap(({ source: lockfile, packages }) => {
        const file = buildRootRelativePath(lockfile.path, folders.cwd, posixRoot);
        const bytes = readOptionalBytes(source, file, file);
        const text = bytes === undefined ? '' : decodeCachedText(source, bytes, file);
        return packages.map((reported) => ({
            ...reported,
            file,
            line: findLockedPackageLine(text, reported.package.name, reported.package.version),
        }));
    });
}

/**
One vulnerability is one finding, whose rule is the first advisory ID of its group, on the line of the package in its
lockfile. A finding names the lockfile by its full path, because normalizeToolFindings reads a relative path from the folder
that the tool ran in.
*/
export function parseOsvScannerFindings(output: ToolOutput): Finding[] {
    return parseOsvScannerPackages(output.stdout, output.root, output).flatMap((reported) =>
        listAdvisoryGroups(reported).map((ids) => ({
            check: output.check,
            file: join(output.root, reported.file),
            line: reported.line,
            rule: ids[0],
            message: formatVulnerability(reported, ids),
            fixable: false,
        })),
    );
}
