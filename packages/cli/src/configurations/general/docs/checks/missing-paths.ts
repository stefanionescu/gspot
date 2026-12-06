import { join, posix } from 'node:path';
import { statSync, readdirSync } from 'node:fs';
import type { Session } from '#cli/types/tools.ts';
import type { Scope } from '#cli/types/settings.ts';
import type { ProseLine } from '#cli/types/parsers.ts';
import { LEADING_DOT_SLASH } from '#cli/config/engine.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { selectScopePath } from '#cli/repository/scopes.ts';
import { PACKAGE_JSON } from '#cli/config/parsers/projects.ts';
import { NPM_BIN_FOLDER } from '#cli/config/tools/programs.ts';
import { miseTasksSchema } from '#cli/schemas/configurations.ts';
import { listProseLines } from '#cli/parsers/formats/markdown.ts';
import { parseTomlFile } from '#cli/parsers/formats/toml/parse.ts';
import { MISE_TASK_FOLDERS } from '#cli/config/repository/setup.ts';
import { listGeneratedPaths } from '#cli/repository/files/classify.ts';
import { readPackageJson } from '#cli/parsers/projects/dependencies.ts';
import { listFileTaskNames } from '#cli/repository/setup/mise-tasks.ts';
import { listExecutableNames } from '#cli/system/processes/programs.ts';
import { buildGitignoreMatcher } from '#cli/repository/files/gitignore.ts';
import { listWorkspaceMembers } from '#cli/repository/projects/workspaces.ts';
import { MISE_FILES, MISE_CONFIG_GLOB } from '#cli/config/repository/files.ts';
import { listGeneratorOutputs } from '#cli/configurations/generator-outputs.ts';
import type { PathIndex, TaskNames } from '#cli/types/configurations/general.ts';
import { includeParentFolders, listEnclosingFolders } from '#cli/system/paths.ts';
import { findBytes, readTrackedText, decodeCachedText } from '#cli/system/files/reads.ts';
import { TRAILING_SLASH, WHITESPACE_RUN, GLOB_SPECIAL_CHARACTERS } from '#cli/config/system.ts';
import type { CheckCode, CheckFinding, CheckSession, PlannedCheck } from '#cli/types/engine.ts';

import {
    BUN_RUN,
    MISE_RUN,
    TASK_FILE,
    DOCS_RULES,
    RUN_COMMAND,
    CHANGELOG_FILE,
    COMMAND_FENCES,
    FILE_EXTENSION,
    PATH_CHARACTERS,
    TITLE_ATTRIBUTE,
    PATH_TOKEN_SKIPS,
    REMOTE_ARGUMENTS,
    TOKEN_SEPARATORS,
    TRAILING_PUNCTUATION,
    RELATIVE_PATH_PREFIXES,
    MISSING_PATH_EXPLANATIONS,
} from '#cli/config/configurations/docs.ts';

/**
List the files that the generator checks of every scope write, with the settings of each scope, because a document may
name a file that a child scope generates.
*/
function listGeneratorPaths(session: Session): string[] {
    return session.scopes.flatMap((scope) =>
        scope.configurations
            .flatMap((configuration) => configuration.checks)
            .flatMap((check) => listGeneratorOutputs(session, scope, check.generator_outputs ?? []).listed)
            .filter((output) => output.kind !== 'pattern')
            .map((output) => output.path),
    );
}

function listRepositoryPaths(session: Session, planned: PlannedCheck): Set<string> {
    const repositoryPaths = includeParentFolders(session.repository.files.map((file) => file.path));
    const generatedPaths = includeParentFolders([...listGeneratedPaths(session.repository.files)]);
    for (const path of generatedPaths) repositoryPaths.add(path);
    const configs = planned.scope.configurations.flatMap((configuration) => configuration.configs);
    for (const config of configs) repositoryPaths.add(config.path);
    for (const path of listGeneratorPaths(session)) repositoryPaths.add(path);
    // A check ID reads like a path, such as docs/lychee, and a document may name it.
    const checkNames = [
        ...readConfigurations()
            .values()
            .flatMap((configuration) => configuration.checks),
        ...Object.values(session.settings.commandChecks),
    ].map((check) => check.id);
    for (const name of checkNames) repositoryPaths.add(name);
    return repositoryPaths;
}

function isMissing(token: string, file: string, index: PathIndex): boolean {
    const clean = token.replace(LEADING_DOT_SLASH, '').replace(TRAILING_SLASH, '');
    const relative = posix.normalize(posix.join(posix.dirname(file), clean));
    if (index.paths.has(relative) || [relative, clean].some((path) => index.isIgnored(path))) return false;
    if (RELATIVE_PATH_PREFIXES.some((prefix) => token.startsWith(prefix))) return true;
    const first = clean.split('/', 1)[0] ?? '';
    return !index.paths.has(clean) && (index.paths.has(first) || (!first.includes('.') && FILE_EXTENSION.test(clean)));
}

function validateProseLine(file: string, prose: ProseLine, index: PathIndex): CheckFinding[] {
    const { number, text: line } = prose;
    const paths = listPathTokens(line)
        .filter((token) => !prose.command || !posix.normalize(token).startsWith('../'))
        .filter((token) => isMissing(token, prose.command ? '' : file, index))
        .map((token) => ({
            file,
            line: number,
            rule: DOCS_RULES.missingPath,
            message: `${token} names no tracked file or folder.`,
        }));
    const runs = line
        .matchAll(RUN_COMMAND)
        .filter((match) => {
            const command = match[0];
            const names = command.startsWith(MISE_RUN) ? index.tasks.mise : index.tasks.scripts;
            const name = command.slice(command.lastIndexOf(' ') + 1);
            if (names.has(name) || (command.startsWith(BUN_RUN) && (name.includes('/') || FILE_EXTENSION.test(name))))
                return false;
            return (
                !command.startsWith(BUN_RUN) ||
                listExecutableNames(name).every((binary) => !index.tasks.binaries.has(binary))
            );
        })
        .map((match) => ({
            file,
            line: number,
            rule: DOCS_RULES.missingTask,
            message: `${match[0]} names no task or script.`,
        }))
        .toArray();
    return [...paths, ...runs];
}

function listPackageBinaries(session: Session, folders: string[]): string[] {
    return folders.flatMap((folder) => {
        const manifest = readPackageJson(session.cache, posix.join(folder, PACKAGE_JSON));
        const bin = manifest?.bin;
        if (typeof bin === 'string') {
            const name = manifest?.name?.split('/').at(-1);
            return name === undefined ? [] : [name];
        }
        return typeof bin === 'object' ? Object.keys(bin).filter((name) => typeof bin[name] === 'string') : [];
    });
}

/**
List the mise tasks that a scope can run: the tasks of the mise files of the scope and of the scopes above it, with
their aliases, and the file tasks of their task folders.
*/
function listMiseTaskNames(session: Session, ancestors: Scope[]): string[] {
    const files = [
        ...new Set(
            ancestors.flatMap(({ path }) => {
                const isMiseConfig = buildPathMatcher([
                    posix.join(
                        path.replaceAll(GLOB_SPECIAL_CHARACTERS, (match) => `\\${match}`),
                        MISE_CONFIG_GLOB,
                    ),
                ]);
                return [
                    ...MISE_FILES.map((file) => posix.join(path, file)),
                    ...session.repository.files.map(({ path }) => path).filter((path) => isMiseConfig(path)),
                ];
            }),
        ),
    ];
    return [
        ...files.flatMap((file) => {
            const bytes = findBytes(session.cache, file, file);
            const text = bytes === undefined ? undefined : decodeCachedText(session.cache, bytes, file);
            if (text === undefined) return [];
            const { tasks } = parseTomlFile(file, text, miseTasksSchema);
            return Object.entries(tasks).flatMap(([name, task]) => {
                const alias = typeof task === 'object' && !Array.isArray(task) ? task.alias : undefined;
                return [name, ...[alias ?? []].flat()];
            });
        }),
        ...ancestors.flatMap(({ path }) =>
            MISE_TASK_FOLDERS.flatMap((taskFolder) => {
                const folder = posix.join(path, taskFolder);
                const escaped = folder.replaceAll(GLOB_SPECIAL_CHARACTERS, (match) => `\\${match}`);
                return session.repository.files
                    .map(({ path }) => path)
                    .filter(buildPathMatcher([`${escaped}/**`]))
                    .flatMap((file) => listFileTaskNames(posix.relative(folder, file)));
            }),
        ),
    ];
}

function readTaskNames(session: Session, scopePath: string): TaskNames {
    const ancestors = listEnclosingFolders(scopePath).flatMap((folder) =>
        session.scopes.filter((scope) => scope.path === folder),
    );
    let scripts: string[] = [];
    let packages: string[] = [];
    for (const { path } of ancestors) {
        const found = readPackageJson(session.cache, posix.join(path, PACKAGE_JSON));
        if (found === undefined) continue;
        scripts = found.scripts === undefined ? [] : Object.keys(found.scripts);
        packages = [path, ...(path === '' ? listWorkspaceMembers(session.cache) : [])];
        break;
    }
    return {
        mise: new Set(listMiseTaskNames(session, ancestors)),
        scripts: new Set(scripts),
        binaries: new Set([
            ...listPackageBinaries(session, packages),
            ...ancestors.flatMap(({ path }) => {
                const folder = join(session.root, path, NPM_BIN_FOLDER);
                return statSync(folder, { throwIfNoEntry: false })?.isDirectory() === true ? readdirSync(folder) : [];
            }),
        ]),
    };
}

function isCommandFence(language: string | null | undefined, written: string | null | undefined): boolean {
    const attributes = (written ?? '').split(WHITESPACE_RUN);
    return (
        COMMAND_FENCES.has(language ?? '') && attributes.every((attribute) => !attribute.startsWith(TITLE_ATTRIBUTE))
    );
}

function listPathTokens(line: string): string[] {
    let text = line;
    for (const pattern of REMOTE_ARGUMENTS) text = text.replaceAll(pattern, '');
    return text
        .split(TOKEN_SEPARATORS)
        .map((token) => {
            let end = token.length;
            while (end > 0 && TRAILING_PUNCTUATION.includes(token.charAt(end - 1))) end -= 1;
            return token.slice(0, end);
        })
        .filter(
            (token) =>
                token.includes('/') &&
                PATH_CHARACTERS.test(token) &&
                PATH_TOKEN_SKIPS.every((skip) => !skip.test(token)),
        );
}

function isCausedByChange(finding: CheckFinding, narrowed: string[], session: Session): boolean {
    if (narrowed.includes(finding.file)) return true;
    if (finding.rule === DOCS_RULES.missingTask) return narrowed.some((path) => TASK_FILE.test(path));
    const tracked = new Set(session.repository.files.map(({ path }) => path));
    const token = finding.message.split(' ', 1)[0]?.replace(LEADING_DOT_SLASH, '').replace(TRAILING_SLASH, '') ?? '';
    const target = posix.normalize(posix.join(posix.dirname(finding.file), token));
    return narrowed
        .filter((path) => !tracked.has(path))
        .some((path) => [token, target].some((name) => path === name || path.startsWith(`${name}/`)));
}

function checkMissingPaths(session: CheckSession, planned: PlannedCheck): CheckFinding[] {
    const files = planned.files.filter(
        (file) => file.kind === 'source' && !CHANGELOG_FILE.test(file.path) && file.tags.includes('markdown'),
    );
    const repositoryPaths = listRepositoryPaths(session, planned);
    const isIgnored = buildGitignoreMatcher(
        session.cache,
        session.repository.files.map((file) => file.path),
    );
    const projects = Map.groupBy(files, (file) => selectScopePath(file.path, session.scopes));
    const findings = [...projects].flatMap(([scopePath, sources]) => {
        const index: PathIndex = { paths: repositoryPaths, isIgnored, tasks: readTaskNames(session, scopePath) };
        return sources.flatMap((file) => {
            const text = readTrackedText(session.cache, file.path);
            return listProseLines(text, isCommandFence).flatMap((prose) => validateProseLine(file.path, prose, index));
        });
    });
    const narrowed = session.selection?.paths;
    return narrowed === undefined
        ? findings
        : findings.filter((finding) => isCausedByChange(finding, narrowed, session));
}

export const DOCS_MISSING_PATHS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'docs/missing-paths': { check: checkMissingPaths, explanations: MISSING_PATH_EXPLANATIONS },
};
