import { isUtf8 } from 'node:buffer';
import type { RunCache } from '#cli/types/system.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { compareText } from '#cli/system/text/order.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { PACKAGE_JSON } from '#cli/config/parsers/projects.ts';
import { YAML_EXTENSIONS } from '#cli/config/parsers/formats.ts';
import { MARKDOWN_EXTENSION } from '#cli/config/repository/files.ts';
import { isInFolder, readUnlessMissing } from '#cli/system/paths.ts';
import { readPackageJson } from '#cli/parsers/projects/dependencies.ts';
import { readGitText, readGitSetting } from '#cli/repository/git/run.ts';
import { statSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { listConflictingConfigs } from '#cli/repository/setup/conflicts.ts';
import { sep, join, dirname, resolve, basename, relative } from 'node:path';
import { LINE_BREAK, GSPOT_FOLDER, EXECUTABLE_BITS } from '#cli/config/system.ts';
import { readOptionalBytes, readContainedPath } from '#cli/system/files/reads.ts';
import { TRAILING_NEWLINE, GIT_PATH_ARGUMENTS, HOOKS_PATH_SETTING } from '#cli/config/repository/git.ts';

import type {
    CiProvider,
    Repository,
    LintCommandFile,
    RepositoryHooks,
    RepositorySetup,
    LintCommandSearch,
} from '#cli/types/repository.ts';
import {
    LFS_HOOKS,
    HUSKY_PATH,
    AGENT_FILES,
    CI_PROVIDERS,
    HOOK_SHEBANG,
    LINT_FOLDERS,
    RULE_FOLDERS,
    COMMAND_FILES,
    KEPT_DOT_FILE,
    GITLAB_CI_FILE,
    LEFTHOOK_NAMES,
    LFS_PUSH_CALLS,
    PRE_COMMIT_FILE,
    REMOTE_URL_USER,
    FOREIGN_CI_FILES,
    GITLAB_CI_FOLDER,
    LFS_GUARD_PREFIX,
    LEFTHOOK_PREFIXES,
    REMOTE_URL_SCHEME,
    ORIGIN_URL_SETTING,
    SAMPLE_HOOK_SUFFIX,
    LEFTHOOK_EXTENSIONS,
    FOREIGN_HOOK_FOLDERS,
    SIMPLE_GIT_HOOKS_KEY,
    GITHUB_WORKFLOWS_FOLDER,
} from '#cli/config/repository/setup.ts';

function isCiFile(path: string): boolean {
    if (FOREIGN_CI_FILES.has(path) || path === GITLAB_CI_FILE) return true;
    if (!path.startsWith(GITHUB_WORKFLOWS_FOLDER) && !path.startsWith(GITLAB_CI_FOLDER)) return false;
    return YAML_EXTENSIONS.some((extension) => path.endsWith(extension));
}

function listFolder(root: string, folder: string): string[] {
    if (readUnlessMissing(() => statSync(join(root, folder))) === undefined) return [];
    const target = readContainedPath(root, folder);
    if (target === undefined || !statSync(target).isDirectory()) return [];
    return readdirSync(target)
        .toSorted((left, right) => compareText(left, right))
        .filter((name) => !name.startsWith('.') || name === KEPT_DOT_FILE);
}

function detectHookFolder(
    root: string,
    folder: string,
    hooksPath: string,
): RepositorySetup['hooks'][number] | undefined {
    if (hooksPath === folder) return undefined;
    const files = listFolder(root, folder).filter(
        (name) => readUnlessMissing(() => statSync(join(root, folder, name)))?.isFile() === true,
    );
    if (files.length === 0) return undefined;
    return { kind: folder === HUSKY_PATH ? 'husky' : 'githooks', path: folder, files };
}

function readHooksPathSetup(hooksPath: string, folder: string): RepositorySetup['hooks'] {
    if (hooksPath === '') return [];
    const hooksParent = dirname(folder);
    const hooksName = basename(folder);
    return [
        {
            kind: 'hooksPath',
            path: hooksPath,
            files: listFolder(hooksParent, hooksName).filter(
                (name) => readUnlessMissing(() => statSync(join(hooksParent, hooksName, name)))?.isFile() === true,
            ),
        },
    ];
}

function listHookFolders(root: string, hooksPath: string, folder: string): RepositorySetup['hooks'] {
    return [
        ...readHooksPathSetup(hooksPath, folder),
        ...FOREIGN_HOOK_FOLDERS.map((folder) => detectHookFolder(root, folder, hooksPath)).filter(
            (hook) => hook !== undefined,
        ),
    ];
}

function listHookTools(root: string): RepositorySetup['hooks'] {
    const packageJson = readPackageJson(root, PACKAGE_JSON);
    const isPackageHooks = packageJson?.[SIMPLE_GIT_HOOKS_KEY] !== undefined;
    const hookNames = [
        ...LEFTHOOK_NAMES.flatMap((name) =>
            LEFTHOOK_EXTENSIONS.flatMap((extension) =>
                LEFTHOOK_PREFIXES.map((prefix) => `${prefix}${name}.${extension}`),
            ),
        ),
        PRE_COMMIT_FILE,
    ];
    const present = hookNames.filter((name) => readUnlessMissing(() => statSync(join(root, name))) !== undefined);
    const lefthook = present.find((name) => name !== PRE_COMMIT_FILE);
    return [
        ...(lefthook === undefined ? [] : [{ kind: 'lefthook' as const, path: lefthook, files: [] }]),
        ...(present.includes(PRE_COMMIT_FILE)
            ? [{ kind: 'pre-commit' as const, path: PRE_COMMIT_FILE, files: [] }]
            : []),
        ...(isPackageHooks ? [{ kind: 'simple-git-hooks' as const, path: PACKAGE_JSON, files: [] }] : []),
    ];
}

function isLfsHookScript(folder: string, name: string): boolean {
    if (!(LFS_HOOKS as readonly string[]).includes(name)) return false;
    const lines = readFileSync(join(folder, name), 'utf8').trim().split(LINE_BREAK);
    const call = lines.at(-1) ?? '';
    const isCall = call === `git lfs ${name} "$@"` || (name === 'pre-push' && LFS_PUSH_CALLS.has(call));
    return lines[0] === HOOK_SHEBANG && isCall && lines.slice(1, -1).every((line) => line.startsWith(LFS_GUARD_PREFIX));
}

function listGitFolderHooks(root: string, folder: string): RepositorySetup['hooks'] {
    if (readUnlessMissing(() => statSync(folder))?.isDirectory() !== true) return [];
    const files = readdirSync(folder).filter((name) => {
        if (name.endsWith(SAMPLE_HOOK_SUFFIX)) return false;
        const stat = readUnlessMissing(() => statSync(join(folder, name)));
        return (
            stat?.isFile() === true &&
            (process.platform === 'win32' || (stat.mode & EXECUTABLE_BITS) !== 0) &&
            !isLfsHookScript(folder, name)
        );
    });
    const nativePath = relative(root, folder);
    const path = sep === '/' ? nativePath : nativePath.split(sep).join('/');
    return files.length === 0 ? [] : [{ kind: 'hooksPath', path, files }];
}

/**
Read the hooks that a clone already runs: another hooks folder, a tool hooks folder, and hook manager settings. A
`.husky`, `.githooks`, or `.git-hooks` folder runs only while core.hooksPath points into it, and a hook manager runs
only after its own install wrote a hook for Git, so a clone that never installed one gets the gspot hooks.
*/
export async function readHooks(repository: Pick<Repository, 'root'>): Promise<RepositoryHooks> {
    const { root } = repository;
    const written = await readGitSetting(root, HOOKS_PATH_SETTING);
    const nativeHooksPath = relative(root, resolve(root, written ?? ''));
    const hooksPath = sep === '/' ? nativeHooksPath : nativeHooksPath.split(sep).join('/');
    const isHusky = hooksPath === HUSKY_PATH || hooksPath.startsWith(`${HUSKY_PATH}/`);
    const isOwn = hooksPath === GSPOT_PATHS.hooks || isHusky;
    const folderLine = await readGitText(root, [...GIT_PATH_ARGUMENTS, 'hooks'], { cancelSignal: undefined });
    const folder = folderLine.replace(TRAILING_NEWLINE, '');
    const folders = listHookFolders(root, isOwn ? '' : hooksPath, folder);
    const gitHooks = listGitFolderHooks(root, folder);
    const hooks = [
        ...folders.filter((hook) => hook.kind === 'hooksPath' || isInFolder(hooksPath, hook.path)),
        ...(gitHooks.length === 0 ? [] : listHookTools(root)),
        ...(written === undefined ? gitHooks : []),
    ];
    return { hooksPath, hooks };
}

export async function detectCiProvider(root: string, paths: string[]): Promise<CiProvider | null> {
    const ciFiles = paths.filter((path) => isCiFile(path));
    if (ciFiles.includes(GITLAB_CI_FILE)) return 'gitlab';
    if (ciFiles.some((path) => path.startsWith(GITHUB_WORKFLOWS_FOLDER))) return 'github';
    const remote = (await readGitSetting(root, ORIGIN_URL_SETTING)) ?? '';
    const host = remote.replace(REMOTE_URL_SCHEME, '').replace(REMOTE_URL_USER, '');
    return (
        CI_PROVIDERS.find((provider) => host.startsWith(`${provider}.com:`) || host.startsWith(`${provider}.com/`)) ??
        null
    );
}

export async function readRepositorySetup(
    cache: RunCache,
    repository: Pick<Repository, 'files'>,
): Promise<RepositorySetup> {
    const root = cache.root;
    const { files } = repository;
    const paths = new Set(files.map((file) => file.path));
    const conflictingConfigs = listConflictingConfigs(root, files, readConfigurations().values());
    const { hooks } = await readHooks({ root });
    return {
        conflictingConfigs: new Map(
            conflictingConfigs.map((conflictingConfig) => [
                JSON.stringify([
                    conflictingConfig.tool,
                    conflictingConfig.path,
                    conflictingConfig.table,
                    conflictingConfig.key,
                ]),
                conflictingConfig,
            ]),
        )
            .values()
            .toArray(),
        hooks,
        ci: [...paths].filter((path) => isCiFile(path)).toSorted(compareText),
        agentFiles: AGENT_FILES.filter((name) => paths.has(name)),
        ruleFolders: RULE_FOLDERS.filter(
            (name) =>
                readUnlessMissing(() => lstatSync(join(root, name)))?.isSymbolicLink() === true ||
                listFolder(root, name).some((child) => child.endsWith(MARKDOWN_EXTENSION)),
        ),
        lintFolders: LINT_FOLDERS.filter((name) => listFolder(root, name).length > 0),
    };
}

/**
Read CI, hook and package files that can run linter commands. The encoding check handles invalid UTF-8.
*/
export function readCommandFiles({ root, files }: Pick<LintCommandSearch, 'root' | 'files'>): LintCommandFile[] {
    return files.flatMap(({ path, kind }) => {
        if (kind !== 'source' || isInFolder(path, GSPOT_FOLDER)) return [];
        const source = isCiFile(path) ? 'ci' : COMMAND_FILES.find((file) => file.path.test(path))?.source;
        if (source === undefined) return [];
        const bytes = readOptionalBytes(root, path, path);
        return bytes === undefined || !isUtf8(bytes) ? [] : [{ path, text: bytes.toString('utf8'), source }];
    });
}
