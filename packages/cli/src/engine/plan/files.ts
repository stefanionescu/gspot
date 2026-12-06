import { isUtf8 } from 'node:buffer';
import { remember } from '#cli/system/cache.ts';
import type { Scope } from '#cli/types/settings.ts';
import { ROOT_RUNS } from '#cli/config/manifests.ts';
import type { Check } from '#cli/types/manifests.ts';
import { selectScope } from '#cli/repository/scopes.ts';
import { isRootOnlyCheck } from '#cli/manifests/checks.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import type { TrackedFile } from '#cli/types/repository.ts';
import { listPathTags } from '#cli/repository/files/tags.ts';
import { readBytes, UTF8_FILES } from '#cli/system/files/reads.ts';
import type { ScopeCheck, SessionBase } from '#cli/types/tools.ts';
import { getTable, buildPathIgnores } from '#cli/settings/tables.ts';
import { GSPOT_FOLDER, BYTES_PER_KILOBYTE } from '#cli/config/system.ts';
import { FILES_PLACEHOLDER, IGNORED_PATHS_MESSAGE } from '#cli/config/engine.ts';
import { listSelectedFiles, buildSelectedFileMatcher } from '#cli/repository/files/selection.ts';
import { TEXT_TAG, SYMLINK_TAG, SYMLINK_MODE, SETTINGS_FILE } from '#cli/config/repository/files.ts';
import type { PlannedCheck, RunSelection, PlanInventory, ScopePlanContext } from '#cli/types/engine.ts';

function listScopeFiles(context: ScopePlanContext, scopePath: string, runs: Check['runs']): TrackedFile[] {
    const { inventory, session, children } = context;
    let files = inventory.scopeFiles.get(scopePath);
    if (files === undefined) {
        files = session.repository.files.filter(
            (file) => scopePath === '' || file.path === scopePath || file.path.startsWith(`${scopePath}/`),
        );
        inventory.scopeFiles.set(scopePath, files);
    }
    if (runs !== 'scope') return files;
    const key = JSON.stringify([scopePath, children]);
    let own = inventory.ownFiles.get(key);
    if (own === undefined) {
        own = files.filter((file) =>
            children.every((child) => child !== '' && file.path !== child && !file.path.startsWith(`${child}/`)),
        );
        inventory.ownFiles.set(key, own);
    }
    return own;
}

function listTestedFiles(context: ScopePlanContext, scopePath: string, runs: Check['runs']): TrackedFile[] {
    const { narrowedFiles } = context.inventory;
    if (narrowedFiles === undefined) return listScopeFiles(context, scopePath, runs);
    return narrowedFiles.filter(
        (file) =>
            (scopePath === '' || file.path === scopePath || file.path.startsWith(`${scopePath}/`)) &&
            (runs !== 'scope' ||
                context.children.every(
                    (child) => child !== '' && file.path !== child && !file.path.startsWith(`${child}/`),
                )),
    );
}

function listProjectMatches(
    scope: Scope,
    { check, configuration }: Pick<ScopeCheck, 'check' | 'configuration'>,
    { scopeFiles, scopePath }: { scopeFiles: TrackedFile[]; scopePath: string },
): TrackedFile[] {
    const owners = check.files ?? (configuration?.group === 'language' ? configuration.files : undefined);
    const isEveryFileRead = ROOT_RUNS.includes(check.runs) && check.files === undefined;
    const projectFiles =
        configuration === undefined || isEveryFileRead
            ? scopeFiles
            : scopeFiles.filter((file) => file.path !== GSPOT_FOLDER && !file.path.startsWith(`${GSPOT_FOLDER}/`));
    return owners === undefined ? projectFiles : listSelectedFiles(owners, projectFiles, { ...scope, path: scopePath });
}

function listProjectCheckFiles(context: ScopePlanContext, scopeCheck: ScopeCheck, scopePath: string): TrackedFile[] {
    const { check } = scopeCheck;
    const testedFiles = listTestedFiles(context, scopePath, check.runs);
    const matches = listProjectMatches(context.scope, scopeCheck, { scopeFiles: testedFiles, scopePath });
    const { files } = stripIgnoredFiles(matches, check, context.scope);
    if (listNarrowedFiles(context, scopeCheck, files).length === 0) return [];
    const scopeFiles = listScopeFiles(context, scopePath, check.runs);
    return check.runs === 'scope' || check.binary_files === true
        ? scopeFiles
        : scopeFiles.filter((file) => file.kind !== 'binary');
}

function listRunFiles(context: ScopePlanContext, scopeCheck: ScopeCheck, scopePath: string): TrackedFile[] {
    const { scope } = context;
    const { check, configuration } = scopeCheck;
    if (check.runs !== 'files') return listProjectCheckFiles(context, scopeCheck, scopePath);
    const testedFiles = listTestedFiles(context, scopePath, check.runs);
    if (configuration !== undefined) return listCheckFiles({ scope, files: testedFiles }, check.id);
    const isMatch = buildPathMatcher(check.files?.paths ?? []);
    return testedFiles.filter((file) => isMatch(file.path));
}

function listNarrowedFiles(context: ScopePlanContext, scopeCheck: ScopeCheck, files: TrackedFile[]): TrackedFile[] {
    const { narrowedPaths, inventory } = context;
    if (narrowedPaths === undefined || inventory.narrowedFiles === undefined) return files;
    const inNarrowed = files.filter((file) => narrowedPaths.has(file.path));
    if (inNarrowed.length === 0) return [];
    return scopeCheck.check.runs === 'files' ? inNarrowed : files;
}

function listDeletedTriggers(context: ScopePlanContext, scopeCheck: ScopeCheck, scopePath: string): string[] {
    const { check, configuration } = scopeCheck;
    if (check.runs === 'files' || context.narrowedPaths === undefined) return [];
    const { session, children, scope } = context;
    const paths = [...context.narrowedPaths]
        .filter(
            (path) =>
                !session.repository.paths.has(path) &&
                (configuration === undefined || (path !== GSPOT_FOLDER && !path.startsWith(`${GSPOT_FOLDER}/`))),
        )
        .filter(
            (path) =>
                (scopePath === '' || path === scopePath || path.startsWith(`${scopePath}/`)) &&
                (check.runs !== 'scope' ||
                    children.every((child) => child !== '' && path !== child && !path.startsWith(`${child}/`))),
        );
    if (check.reads_deleted_paths === true) return paths;
    const owners = check.files ?? (configuration?.group === 'language' ? configuration.files : undefined);
    if (owners === undefined) return paths;
    const isSelected = buildSelectedFileMatcher(owners, { ...scope, path: scopePath });
    return stripIgnoredFiles(
        paths
            .filter((path) => isSelected({ path, tags: listPathTags(path), kind: 'source' }))
            .map((path) => ({ path })),
        check,
        scope,
    ).files.map((file) => file.path);
}

function listToolFiles(
    context: ScopePlanContext,
    scopeCheck: ScopeCheck,
    { files, scopePath }: { files: TrackedFile[]; scopePath: string },
): TrackedFile[] {
    const { check } = scopeCheck;
    const hasFileList = check.command?.some((argument) => FILES_PLACEHOLDER.test(argument)) === true;
    let selected = files;
    if (check.runs === 'files') selected = listNarrowedFiles(context, scopeCheck, files);
    else if (hasFileList) selected = listProjectMatches(context.scope, scopeCheck, { scopeFiles: files, scopePath });
    const readable = selected.filter((file) => isReadableFile(context.session, check, file));
    return check.command === undefined ? readable : readable.filter((file) => !file.tags.includes(SYMLINK_TAG));
}

function addNarrowedLinks(
    { narrowedPaths, session }: ScopePlanContext,
    check: Check,
    selection: Pick<PlannedCheck, 'files' | 'triggerPaths' | 'skip'>,
): Pick<PlannedCheck, 'files' | 'triggerPaths' | 'skip' | 'narrowedLinks'> {
    if (narrowedPaths === undefined || check.symlink_files !== true) return selection;
    const narrowedLinks = session.repository.index
        .filter(({ path, mode }) => mode === SYMLINK_MODE && narrowedPaths.has(path))
        .map(({ path }) => path);
    return { ...selection, triggerPaths: [...selection.triggerPaths, ...narrowedLinks], narrowedLinks };
}

/**
Tell whether a check reads a file.
*/
function isReadableFile(session: Pick<SessionBase, 'scopes' | 'cache'>, check: Check, file: TrackedFile): boolean {
    if (check.binary_files === true) return true;
    if (
        check.large_files !== true &&
        file.size >
            getTable(selectScope(file.path, session.scopes).settings, 'repository').max_file_kilobytes *
                BYTES_PER_KILOBYTE
    )
        return false;
    return (
        !file.tags.includes(TEXT_TAG) ||
        file.tags.includes(SYMLINK_TAG) ||
        remember(session.cache, UTF8_FILES, file.path, () => isUtf8(readBytes(session.cache, file.path)))
    );
}

export function stripIgnoredFiles<File extends Pick<TrackedFile, 'path'>>(
    files: File[],
    check: Check,
    scope: Scope,
): { files: File[]; skip?: PlannedCheck['skip'] } {
    const listIgnores = buildPathIgnores(scope.settings, check);
    // An ignore with no paths and no rule turns the whole check off, and the plan skips the check with the reason of
    // that ignore.
    const selected = files.filter(
        (file) => !listIgnores(file.path).some((ignore) => ignore.paths !== undefined && ignore.rule === undefined),
    );
    return {
        files: selected,
        ...(files.length > 0 &&
            selected.length === 0 && { skip: { cause: 'ignore' as const, note: IGNORED_PATHS_MESSAGE } }),
    };
}

/**
Index the tracked files once per plan: the tracked files among the narrowed paths, and the files under each scope
folder. A change to gspot.toml or to a gspot file can change what every check reads. Such a change leaves the narrowed
files out, so every check plans its whole scope, outside a staged run, which reads only the staged files.
*/
export function buildPlanInventory(
    files: TrackedFile[],
    narrowedPaths: ReadonlySet<string> | undefined,
    selection: RunSelection | undefined,
): PlanInventory {
    const isNarrowed =
        narrowedPaths !== undefined &&
        (selection?.content === 'index' ||
            (!narrowedPaths.has(SETTINGS_FILE) &&
                narrowedPaths.values().every((path) => path !== GSPOT_FOLDER && !path.startsWith(`${GSPOT_FOLDER}/`))));
    return {
        narrowedFiles: isNarrowed ? files.filter((file) => narrowedPaths.has(file.path)) : undefined,
        scopeFiles: new Map(),
        ownFiles: new Map(),
    };
}

/**
Build the test of whether a planned check reads a file. A check reads only the files inside its scope folder. A check
that runs per scope leaves out the files of the child scopes that its plan leaves out, and the files table of the check,
or else of its configuration, selects among the rest. A check with no files table, or with an empty one, reads every
file of its scope.
*/
export function buildCheckedFileMatcher(
    planned: Pick<PlannedCheck, 'check' | 'configuration' | 'scope' | 'children'>,
): (file: Pick<TrackedFile, 'path' | 'tags' | 'kind'>) => boolean {
    const table = planned.check.files ?? planned.configuration?.files;
    const folder = planned.scope.path;
    const children = planned.check.runs === 'scope' ? planned.children : [];
    const isEveryFile =
        table === undefined ||
        [table.extensions, table.filenames, table.paths, table.tags, table.languages].every((values) =>
            Array.isArray(values) ? values.length === 0 : !values,
        );
    const isSelected = isEveryFile ? undefined : buildSelectedFileMatcher(table, planned.scope);
    return (file) =>
        (folder === '' || file.path === folder || file.path.startsWith(`${folder}/`)) &&
        children.every((child) => child !== '' && file.path !== child && !file.path.startsWith(`${child}/`)) &&
        (isSelected === undefined || isSelected(file));
}

export function listCheckedFiles(
    planned: Pick<PlannedCheck, 'check' | 'configuration' | 'scope' | 'children' | 'files'>,
): TrackedFile[] {
    const isChecked = buildCheckedFileMatcher(planned);
    return planned.files.filter((file) => isChecked(file));
}

/**
List the tracked files that a check plans for its folder and gives to no tool: a file over
`repository.max_file_kilobytes`, and a text file that is not UTF-8. A build that runs in a copy imports such files, so
the copy holds them. A check that runs per file plans only the files that its tool reads.
*/
export function listUnreadFiles(
    session: Pick<SessionBase, 'scopes' | 'cache' | 'repository'>,
    planned: Pick<PlannedCheck, 'check' | 'scope' | 'children'>,
): TrackedFile[] {
    const { check, scope } = planned;
    if (check.runs === 'files') return [];
    const scopePath = ROOT_RUNS.includes(check.runs) ? '' : scope.path;
    const children = check.runs === 'scope' ? planned.children : [];
    return session.repository.files.filter(
        (file) =>
            (scopePath === '' || file.path === scopePath || file.path.startsWith(`${scopePath}/`)) &&
            children.every((child) => child !== '' && file.path !== child && !file.path.startsWith(`${child}/`)) &&
            !isReadableFile(session, check, file),
    );
}

/**
Select the files and deleted trigger paths of a planned check. A check that runs once or per scope plans every file of
its scope, apart from a check whose command takes `{files}`: that tool reads only the files that the check selects.
*/
export function selectCheckFiles(
    context: ScopePlanContext,
    scopeCheck: ScopeCheck,
): Pick<PlannedCheck, 'files' | 'triggerPaths' | 'skip' | 'narrowedLinks'> {
    const { scope, children } = context;
    const { check, configuration } = scopeCheck;
    const scopePath = ROOT_RUNS.includes(check.runs) ? '' : scope.path;
    const triggerPaths = listDeletedTriggers(context, scopeCheck, scopePath);
    const isKeepingChildScopes = check.runs !== 'files' || isRootOnlyCheck(configuration, check);
    let files =
        triggerPaths.length === 0
            ? listRunFiles(context, scopeCheck, scopePath)
            : listScopeFiles(context, scopePath, check.runs);
    files = listToolFiles(context, scopeCheck, { files, scopePath });
    if (!isKeepingChildScopes)
        files = files.filter((file) =>
            children.every((child) => child !== '' && file.path !== child && !file.path.startsWith(`${child}/`)),
        );
    const unreadablePaths = check.binary_files === true ? context.session.repository.unreadablePaths : [];
    return addNarrowedLinks(context, check, {
        ...stripIgnoredFiles(files, check, scope),
        triggerPaths: [...triggerPaths, ...unreadablePaths],
    });
}

export function listCheckFiles(planned: Pick<PlannedCheck, 'scope' | 'files'>, checkId: string): TrackedFile[] {
    return planned.scope.configurations.flatMap((configuration) =>
        configuration.checks
            .filter((check) => check.id === checkId)
            .flatMap((check) => listSelectedFiles(check.files ?? configuration.files, planned.files, planned.scope)),
    );
}

/**
Tell whether a check selects one of the given files, before ignores and narrowing, as a run selects them. A check of
commit messages or of pushed history reads commits, and a command check from gspot.toml names its own program, so
these always count.
*/
export function hasFilesToCheck(files: TrackedFile[], { scope, check, configuration }: ScopeCheck): boolean {
    if (configuration === undefined || check.stage === 'message' || check.runs === 'history') return true;
    const scopePath = ROOT_RUNS.includes(check.runs) ? '' : scope.path;
    const scopeFiles = files.filter(
        (file) => scopePath === '' || file.path === scopePath || file.path.startsWith(`${scopePath}/`),
    );
    const matches =
        check.runs === 'files'
            ? listCheckFiles({ scope, files: scopeFiles }, check.id)
            : listProjectMatches(scope, { check, configuration }, { scopeFiles, scopePath });
    return matches.length > 0;
}
