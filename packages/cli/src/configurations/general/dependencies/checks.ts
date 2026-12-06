import semver from 'semver';
import { posix } from 'node:path';
import { getTable } from '#cli/settings/tables.ts';
import type { Session } from '#cli/types/tools.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import { listEnclosingFolders } from '#cli/system/paths.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import { miseToolsSchema } from '#cli/schemas/repository.ts';
import type { DependencySections } from '#cli/types/parsers.ts';
import { parseCheckedFile } from '#cli/configurations/syntax.ts';
import { importerSectionsSchema } from '#cli/schemas/parsers.ts';
import { findMiseFilePin } from '#cli/repository/projects/pin.ts';
import type { MisePin, MiseFile } from '#cli/types/repository.ts';
import { parseTomlFile } from '#cli/parsers/formats/toml/parse.ts';
import { GSPOT_FOLDER, GLOB_SPECIAL_CHARACTERS } from '#cli/config/system.ts';
import { listWorkspaceMembers } from '#cli/repository/projects/workspaces.ts';
import { MISE_FILES, MISE_CONFIG_GLOB } from '#cli/config/repository/files.ts';
import type { CheckCode, PlannedCheck, CheckFinding } from '#cli/types/engine.ts';
import { findWrittenPackageManager } from '#cli/repository/projects/package-manager.ts';
import { findBytes, readTrackedText, decodeCachedText } from '#cli/system/files/reads.ts';
import { readPackageJson, listInstalledDependencies } from '#cli/parsers/projects/dependencies.ts';

import {
    parseSpecifier,
    listLockfileUrls,
    SPECIFIER_PARSERS,
    findNearestLockfile,
} from '#cli/parsers/projects/lockfiles.ts';
import {
    LOCKFILES,
    PACKAGE_JSON,
    IMPORTER_LOCKFILES,
    PNPM_ROOT_IMPORTER,
    JAVASCRIPT_LOCKFILES,
} from '#cli/config/parsers/projects.ts';
import {
    NPM_TOOL_PREFIX,
    DEPENDENCY_RULES,
    DOWNLOAD_PROTOCOLS,
    LOCKFILE_KEY_SUFFIX,
    LOCKFILE_EXPLANATIONS,
    LOCKFILE_WITHOUT_PEERS,
    LOCKFILE_UPDATE_COMMANDS,
    UNBUNDLED_PACKAGE_MANAGERS,
    PACKAGE_MANAGER_PIN_EXPLANATIONS,
} from '#cli/config/configurations/dependencies.ts';

function validateUrl(url: URL, hosts: Set<string>): string | undefined {
    if (url.protocol !== 'https:') return `${url.href} is not HTTPS.`;
    return hosts.has(url.host) ? undefined : `${url.host} is not an allowed registry host.`;
}

function findUrlOffset(text: string, url: string, start: number): number {
    let offset = text.indexOf(url, start);
    while (offset !== -1 && LOCKFILE_KEY_SUFFIX.test(text.slice(offset + url.length)))
        offset = text.indexOf(url, offset + url.length);
    return offset;
}

function validateLockfileHosts(session: Session, path: string, hosts: Set<string>): CheckFinding[] {
    const text = readTrackedText(session.cache, path);
    let nextOffset = 0;
    return listLockfileUrls(path, text).flatMap((url) => {
        const offset = findUrlOffset(text, url, nextOffset);
        nextOffset = offset === -1 ? nextOffset : offset + url.length;
        const parsed = URL.parse(url);
        const message =
            parsed !== null && DOWNLOAD_PROTOCOLS.has(parsed.protocol) ? validateUrl(parsed, hosts) : undefined;
        return message === undefined
            ? []
            : [
                  {
                      file: path,
                      ...getPosition(text, Math.max(0, offset)),
                      rule: DEPENDENCY_RULES.host,
                      message,
                  },
              ];
    });
}

function listForeignLockfileFindings(files: PlannedCheck['files']): CheckFinding[] {
    const pathsByPackageManager = new Map<string, string>();
    for (const file of files) {
        const lockfile = LOCKFILES.find((each) => each.file === posix.basename(file.path));
        const kind =
            lockfile !== undefined && 'configuration' in lockfile && lockfile.configuration === 'javascript'
                ? lockfile.packageManager
                : undefined;
        if (kind !== undefined && !pathsByPackageManager.has(kind)) pathsByPackageManager.set(kind, file.path);
    }
    if (pathsByPackageManager.size <= 1) return [];
    const listed = pathsByPackageManager.values().toArray().join(', ');
    return pathsByPackageManager
        .values()
        .drop(1)
        .map((path) => ({
            file: path,
            line: 1,
            rule: DEPENDENCY_RULES.foreignLockfile,
            message: `This scope holds lockfiles of ${String(pathsByPackageManager.size)} package managers: ${listed}. Keep one.`,
        }))
        .toArray();
}

/**
Read the pin of a tool from the mise files of the scope folder and the folders above it, nearest first, and report each
file that does not parse. A conf.d file has no fixed name, so the conf.d files of the scope folder come from
planned.files.
*/
function readScopeMisePin(
    session: Session,
    planned: PlannedCheck,
    tool: string,
): { pin: MisePin | undefined; findings: CheckFinding[] } {
    const findings: CheckFinding[] = [];
    const files: MiseFile[] = [];
    const folder = planned.scope.path;
    const isConfigFile = buildPathMatcher([
        posix.join(
            folder.replaceAll(GLOB_SPECIAL_CHARACTERS, (match) => `\\${match}`),
            MISE_CONFIG_GLOB,
        ),
    ]);
    const configFiles = planned.files.map(({ path }) => path).filter((path) => isConfigFile(path));
    const paths = listEnclosingFolders(folder).flatMap((base) => [
        ...MISE_FILES.map((file) => posix.join(base, file)),
        ...(base === folder ? configFiles : []),
    ]);
    for (const path of paths) {
        const bytes = findBytes(session.cache, path, path);
        const text = bytes === undefined ? undefined : decodeCachedText(session.cache, bytes, path);
        if (text === undefined) continue;
        const parsed = parseCheckedFile(path, () => parseTomlFile(path, text, miseToolsSchema));
        if ('error' in parsed) findings.push(parsed.error);
        else files.push({ path, tools: parsed.value.tools });
    }
    return { pin: findMiseFilePin(files, [tool, `${NPM_TOOL_PREFIX}${tool}`]), findings };
}

function compareSpecifiers(
    specifiers: Map<string, string>,
    locked: Map<string, string>,
    lockfilePath: string,
): string[] {
    const changed = [...specifiers].flatMap(([name, specifier]) => {
        const version = locked.get(name);
        if (version === specifier) return [];
        return [
            version === undefined
                ? `package.json declares ${name} ${specifier}, which ${lockfilePath} does not record.`
                : `package.json asks for ${name} ${specifier}, but ${lockfilePath} records ${version}.`,
        ];
    });
    const removed = locked
        .keys()
        .filter((name) => !specifiers.has(name))
        .map((name) => `${lockfilePath} records ${name}, which package.json no longer declares.`)
        .toArray();
    return [...changed, ...removed];
}

function listMissingPinFindings(session: Session, planned: PlannedCheck): CheckFinding[] {
    const folder = planned.scope.path;
    const packageJsonPath = posix.join(folder, PACKAGE_JSON);
    return LOCKFILES.filter(({ file, packageManager }) => {
        if (!UNBUNDLED_PACKAGE_MANAGERS.includes(packageManager)) return false;
        const lockfilePath = posix.join(folder, file);
        const lockfileBytes = findBytes(session.cache, lockfilePath, lockfilePath);
        const lockfileText =
            lockfileBytes === undefined ? undefined : decodeCachedText(session.cache, lockfileBytes, lockfilePath);
        if (lockfileText === undefined) return false;
        const packageJsonBytes = findBytes(session.cache, packageJsonPath, packageJsonPath);
        const packageJsonText =
            packageJsonBytes === undefined
                ? undefined
                : decodeCachedText(session.cache, packageJsonBytes, packageJsonPath);
        return packageJsonText !== undefined;
    }).map(({ packageManager }) => {
        const { pin } = readScopeMisePin(session, planned, packageManager);
        const version = semver.valid(pin?.version) ?? '<version>';
        return {
            file: packageJsonPath,
            line: 1,
            rule: DEPENDENCY_RULES.packageManagerPin,
            message: `CI installs only a pinned ${packageManager}. Add "packageManager": "${packageManager}@${version}" to ${packageJsonPath}.`,
        };
    });
}

function checkLockfiles(session: Session, planned: PlannedCheck): CheckFinding[] {
    const hosts = new Set(getTable(planned.scope.settings, 'dependencies').allowed_registries);
    const files = planned.files.filter(({ path }) => !(path === GSPOT_FOLDER || path.startsWith(`${GSPOT_FOLDER}/`)));
    return [
        ...listForeignLockfileFindings(files),
        ...files.flatMap(({ path }) => {
            return (JAVASCRIPT_LOCKFILES as readonly string[]).includes(posix.basename(path))
                ? validateLockfileHosts(session, path, hosts)
                : [];
        }),
    ];
}

/**
Read the package manager pin of package.json where CI and the tool install read it: packageManager, else
devEngines.packageManager. The check also compares a package manager that the install refuses, and a pin without a
name or a version counts as no pin.
*/
function readComparedPin(session: Session, packageJsonPath: string): { name: string; version: string } | undefined {
    const packageJson = readPackageJson(session.cache, packageJsonPath);
    if (packageJson === undefined) return undefined;
    const written = findWrittenPackageManager(packageJson);
    const name = written?.name;
    const version = written?.version ?? '';
    return name === undefined || version === '' ? undefined : { name, version };
}

function checkPackageManagerPin(session: Session, planned: PlannedCheck): CheckFinding[] {
    const packageJsonPath = posix.join(planned.scope.path, PACKAGE_JSON);
    const writtenPin = readComparedPin(session, packageJsonPath);
    if (writtenPin === undefined) return listMissingPinFindings(session, planned);
    const { name, version } = writtenPin;
    const { pin, findings } = readScopeMisePin(session, planned, name);
    if (pin?.version === undefined || pin.version === version) return findings;
    return [
        ...findings,
        {
            file: packageJsonPath,
            line: 1,
            rule: DEPENDENCY_RULES.packageManagerPin,
            message: `packageManager names ${name} ${version}, but ${pin.path} pins ${name} ${pin.version}. Write one version in both.`,
        },
    ];
}

/**
List the dependency specifiers of package.json or of a lockfile importer. They hold the peer dependencies too, unless
the lockfile leaves those out.
*/
function listSpecifiers(sections: DependencySections<unknown>, lockfile: string): Map<string, string> {
    const installed = listInstalledDependencies(sections);
    const dependencies =
        lockfile === LOCKFILE_WITHOUT_PEERS ? installed : { ...installed, ...sections.peerDependencies };
    return new Map(Object.entries(dependencies).flatMap((dependency) => parseSpecifier(dependency)));
}

/**
Read the dependency specifiers that the lockfile records for a folder. A folder that the lockfile does not record locks
nothing when it is the lockfile folder or a workspace member, and gets no comparison otherwise.
*/
function readLockedSpecifiers(
    session: Session,
    found: { lockfile: (typeof IMPORTER_LOCKFILES)[number]; base: string; text: string },
    folder: string,
): Map<string, string> | undefined {
    const relative = posix.relative(found.base, folder);
    const locked = new Map(
        SPECIFIER_PARSERS[found.lockfile](posix.join(found.base, found.lockfile), found.text).map(
            ([key, workspace]): [string, Map<string, string>] => [
                key === PNPM_ROOT_IMPORTER ? '' : key,
                listSpecifiers(importerSectionsSchema.parse(workspace), found.lockfile),
            ],
        ),
    ).get(relative);
    if (locked !== undefined) return locked;
    if (relative !== '' && !listWorkspaceMembers(session.cache, found.base).includes(folder)) return undefined;
    return new Map();
}

function checkStaleLockfile(session: Session, planned: PlannedCheck): CheckFinding[] {
    const folder = planned.scope.path;
    const packageJsonPath = posix.join(folder, PACKAGE_JSON);
    const found = findNearestLockfile(session.cache, folder, IMPORTER_LOCKFILES);
    if (found === undefined) return [];
    const manifest = readPackageJson(session.cache, packageJsonPath);
    if (manifest === undefined) return [];
    const specifiers = listSpecifiers(manifest, found.lockfile);
    const locked = readLockedSpecifiers(session, found, folder);
    if (locked === undefined) return [];
    const command = LOCKFILE_UPDATE_COMMANDS[found.lockfile];
    return compareSpecifiers(specifiers, locked, found.path).map((message) => ({
        file: packageJsonPath,
        line: 1,
        rule: DEPENDENCY_RULES.staleLockfile,
        message: `${message} Run ${command} and commit the lockfile.`,
    }));
}

export const DEPENDENCIES_CHECKS: Readonly<Record<string, CheckCode>> = {
    'dependencies/lockfiles': { check: checkLockfiles, explanations: LOCKFILE_EXPLANATIONS },
    'dependencies/package-manager-pin': {
        check: checkPackageManagerPin,
        explanations: PACKAGE_MANAGER_PIN_EXPLANATIONS,
    },
    'dependencies/stale-lockfile': { check: checkStaleLockfile },
};
