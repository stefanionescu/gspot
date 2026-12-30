import { join, posix } from 'node:path';
import { statSync, readdirSync } from 'node:fs';
import type { Session } from '#cli/types/tools.ts';
import type { Scope } from '#cli/types/settings.ts';
import { TRAILING_SLASH } from '#cli/config/system.ts';
import { LEADING_DOT_SLASH } from '#cli/config/engine.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { selectScopePath } from '#cli/repository/scopes.ts';
import { listPathTags } from '#cli/repository/files/tags.ts';
import { PACKAGE_JSON } from '#cli/config/parsers/projects.ts';
import { NPM_BIN_FOLDER } from '#cli/config/tools/programs.ts';
import type { ProseLine } from '#cli/types/parsers/formats.ts';
import { listMiseFiles } from '#cli/repository/projects/pin.ts';
import { miseTasksSchema } from '#cli/schemas/configurations.ts';
import { parseTomlFile } from '#cli/parsers/formats/toml/parse.ts';
import { MISE_TASK_FOLDERS } from '#cli/config/repository/setup.ts';
import { parseMarkdownProse } from '#cli/parsers/formats/markdown.ts';
import { listGeneratedPaths } from '#cli/repository/files/classify.ts';
import { readPackageJson } from '#cli/parsers/projects/dependencies.ts';
import { listFileTaskNames } from '#cli/repository/setup/mise-tasks.ts';
import { listExecutableNames } from '#cli/system/processes/programs.ts';
import { buildGitignoreMatcher } from '#cli/repository/files/gitignore.ts';
import { listWorkspaceMembers } from '#cli/repository/projects/workspaces.ts';
import { buildPathMatcher, escapeGlobLiteral } from '#cli/system/patterns.ts';
import { listGeneratorOutputs } from '#cli/configurations/generator-outputs.ts';
import type { PathIndex, TaskNames } from '#cli/types/configurations/general.ts';
import type { CheckCode, CheckFinding, CheckSession, PlannedCheck } from '#cli/types/engine.ts';
import { readTrackedText, decodeCachedText, readOptionalBytes } from '#cli/system/files/reads.ts';
import { readUnlessMissing, includeParentFolders, listEnclosingFolders } from '#cli/system/paths.ts';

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

/**
An unqualified document name can refer to a guide elsewhere in the project. Other dotted names can be settings or
hostnames, so treat them as files only when the change deletes the named path.
*/
function isMissingName(name: string, file: string, index: PathIndex): boolean {
    if (file !== '' && (index.examples.has(name) || index.fileNames.has(name))) return false;
    const deleted = file === '' ? index.deleted : index.deletedNames;
    return deleted.has(name) || (index.selected && listPathTags(name).includes('markdown'));
}

function isMissingProjectPath(path: string, relative: string, index: PathIndex): boolean {
    if (!index.selected) return index.deleted.has(path) || index.deleted.has(relative);
    const first = path.split('/', 1)[0] ?? '';
    return index.paths.has(first) || (!first.includes('.') && FILE_EXTENSION.test(path));
}

function isMissing(token: string, file: string, index: PathIndex): boolean {
    const clean = token.replace(LEADING_DOT_SLASH, '').replace(TRAILING_SLASH, '');
    const relative = posix.normalize(posix.join(posix.dirname(file), clean));
    if (index.paths.has(relative) || [relative, clean].some((path) => index.isIgnored(path))) return false;
    if (RELATIVE_PATH_PREFIXES.some((prefix) => token.startsWith(prefix)))
        return index.selected || index.deleted.has(relative);
    if (index.paths.has(clean)) return false;
    return token.includes('/') ? isMissingProjectPath(clean, relative, index) : isMissingName(token, file, index);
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
    const { tasks } = index;
    if (tasks === undefined) return paths;
    const runs = line
        .matchAll(RUN_COMMAND)
        .filter((match) => {
            const command = match[0];
            const names = command.startsWith(MISE_RUN) ? tasks.mise : tasks.scripts;
            const name = command.slice(command.lastIndexOf(' ') + 1);
            if (names.has(name) || (command.startsWith(BUN_RUN) && (name.includes('/') || FILE_EXTENSION.test(name))))
                return false;
            return (
                !command.startsWith(BUN_RUN) || listExecutableNames(name).every((binary) => !tasks.binaries.has(binary))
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
    const files = [...new Set(ancestors.flatMap(({ path }) => listMiseFiles(path, session.repository.paths)))];
    return [
        ...files.flatMap((file) => {
            const bytes = readOptionalBytes(session.cache, file, file);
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
                const escaped = escapeGlobLiteral(folder);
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
                return readUnlessMissing(() => statSync(folder))?.isDirectory() === true ? readdirSync(folder) : [];
            }),
        ]),
    };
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
                (token.includes('/') || FILE_EXTENSION.test(token)) &&
                PATH_CHARACTERS.test(token) &&
                PATH_TOKEN_SKIPS.every((skip) => !skip.test(token)),
        );
}

/**
An unchanged page can lose a file or task that it names. Check those references against the change before
formatting findings so shell commands and prose keep their own base folders.
*/
function checkMissingPaths(session: CheckSession, planned: PlannedCheck): CheckFinding[] {
    const files = planned.files.filter(
        (file) => file.kind === 'source' && !CHANGELOG_FILE.test(file.path) && file.tags.includes('markdown'),
    );
    const paths = session.repository.files.map((file) => file.path);
    const repository = {
        paths: listRepositoryPaths(session, planned),
        fileNames: new Set(paths.map((path) => posix.basename(path))),
        deleted: includeParentFolders(planned.triggerPaths),
        deletedNames: new Set(planned.triggerPaths.map((path) => posix.basename(path))),
        isIgnored: buildGitignoreMatcher(session.cache, paths),
    };
    const narrowed = session.selection?.paths;
    const hasTaskChanges = narrowed?.some((path) => TASK_FILE.test(path)) === true;
    const projects = Map.groupBy(files, (file) => selectScopePath(file.path, session.scopes));
    return [...projects].flatMap(([scopePath, sources]) => {
        const tasks = readTaskNames(session, scopePath);
        return sources.flatMap((file) => {
            const text = readTrackedText(session.cache, file.path);
            const { lines, examples } = parseMarkdownProse(text, COMMAND_FENCES);
            const isSelected = narrowed === undefined || narrowed.includes(file.path);
            const index = {
                ...repository,
                examples,
                selected: isSelected,
                tasks: isSelected || hasTaskChanges ? tasks : undefined,
            };
            return lines.flatMap((prose) => validateProseLine(file.path, prose, index));
        });
    });
}

export const DOCS_MISSING_PATHS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'docs/missing-paths': { check: checkMissingPaths, explanations: MISSING_PATH_EXPLANATIONS },
};
