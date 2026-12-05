import type { Check } from '#cli/types/manifests.ts';
import { isUtf8File } from '#cli/system/files/reads.ts';
import type { Finding } from '#cli/types/engine/run.ts';
import { BYTES_PER_KILOBYTE } from '#cli/config/system.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import type { TrackedFile } from '#cli/types/repository.ts';
import { getTable, listIgnores } from '#cli/settings/tables.ts';
import { isGspotPath } from '#cli/repository/files/ownership.ts';
import type { Scope, IgnoreRecord } from '#cli/types/settings.ts';
import type { ScopeCheck, SessionBase } from '#cli/types/tools.ts';
import { isRepositoryRun, isRootOnlyCheck } from '#cli/manifests/checks.ts';
import { SYMLINK_MODE, SETTINGS_FILE } from '#cli/config/repository/files.ts';
import { FILES_PLACEHOLDER, IGNORED_PATHS_MESSAGE } from '#cli/config/engine.ts';
import type { PlannedCheck, PlannedScope, RunSelection, PlanInventory } from '#cli/types/engine/plan.ts';
import { listCoveredFiles, buildFileFromPath, buildCoveredFileMatcher } from '#cli/repository/files/selection.ts';
import { isInScope, joinScope, selectScope, listNestedScopes, isOutsideChildScopes } from '#cli/repository/scopes.ts';

function listScopeFiles(planned: PlannedScope, scopePath: string, runs: Check['runs']): TrackedFile[] {
    const { inventory, session, children } = planned;
    let files = inventory.scopeFiles.get(scopePath);
    if (files === undefined) {
        const prefix = joinScope(scopePath, '');
        files = session.repository.files.filter((file) => file.path.startsWith(prefix));
        inventory.scopeFiles.set(scopePath, files);
    }
    if (runs !== 'scope') return files;
    let own = inventory.ownFiles.get(scopePath);
    if (own === undefined) {
        own = files.filter((file) => isOutsideChildScopes(file.path, children));
        inventory.ownFiles.set(scopePath, own);
    }
    return own;
}

function listTestedFiles(planned: PlannedScope, scopePath: string, runs: Check['runs']): TrackedFile[] {
    const { narrowedFiles } = planned.inventory;
    if (narrowedFiles === undefined) return listScopeFiles(planned, scopePath, runs);
    return narrowedFiles.filter(
        (file) =>
            isInScope(file.path, scopePath) && (runs !== 'scope' || isOutsideChildScopes(file.path, planned.children)),
    );
}

function listProjectMatches(
    scope: Scope,
    { check, configuration }: Pick<ScopeCheck, 'check' | 'configuration'>,
    { scopeFiles, scopePath }: { scopeFiles: TrackedFile[]; scopePath: string },
): TrackedFile[] {
    const owners = check.files ?? (configuration?.group === 'language' ? configuration.files : undefined);
    const isEveryFileRead = isRepositoryRun(check) && check.files === undefined;
    const projectFiles =
        configuration === undefined || isEveryFileRead
            ? scopeFiles
            : scopeFiles.filter((file) => !isGspotPath(file.path));
    return owners === undefined ? projectFiles : listCoveredFiles(owners, projectFiles, { ...scope, path: scopePath });
}

function listProjectCheckFiles(planned: PlannedScope, scopeCheck: ScopeCheck, scopePath: string): TrackedFile[] {
    const { check } = scopeCheck;
    const testedFiles = listTestedFiles(planned, scopePath, check.runs);
    const matches = listProjectMatches(planned.scope, scopeCheck, { scopeFiles: testedFiles, scopePath });
    const { files } = stripIgnoredFiles(matches, check, planned.scope);
    if (listNarrowedFiles(planned, scopeCheck, files).length === 0) return [];
    const scopeFiles = listScopeFiles(planned, scopePath, check.runs);
    return check.runs === 'scope' || check.binary_files === true
        ? scopeFiles
        : scopeFiles.filter((file) => file.kind !== 'binary');
}

function listRunFiles(planned: PlannedScope, scopeCheck: ScopeCheck, scopePath: string): TrackedFile[] {
    const { scope } = planned;
    const { check, configuration } = scopeCheck;
    if (check.runs !== 'files') return listProjectCheckFiles(planned, scopeCheck, scopePath);
    const testedFiles = listTestedFiles(planned, scopePath, check.runs);
    if (configuration !== undefined) return listCheckFiles({ scope, files: testedFiles }, check.id);
    const isMatch = buildPathMatcher(check.files?.paths ?? []);
    return testedFiles.filter((file) => isMatch(file.path));
}

function listNarrowedFiles(planned: PlannedScope, scopeCheck: ScopeCheck, files: TrackedFile[]): TrackedFile[] {
    const { narrowedPaths, inventory } = planned;
    if (narrowedPaths === undefined || inventory.narrowedFiles === undefined) return files;
    const inNarrowed = files.filter((file) => narrowedPaths.has(file.path));
    if (inNarrowed.length === 0) return [];
    return scopeCheck.check.runs === 'files' ? inNarrowed : files;
}

function listDeletedTriggers(planned: PlannedScope, scopeCheck: ScopeCheck, scopePath: string): string[] {
    const { check, configuration } = scopeCheck;
    if (check.runs === 'files' || planned.narrowedPaths === undefined) return [];
    const { session, children, scope } = planned;
    const paths = [...planned.narrowedPaths].filter(
        (path) =>
            !session.repository.paths.has(path) &&
            (configuration === undefined || !isGspotPath(path)) &&
            isInScope(path, scopePath) &&
            (check.runs !== 'scope' || isOutsideChildScopes(path, children)),
    );
    if (check.reads_deleted_paths === true) return paths;
    const owners = check.files ?? (configuration?.group === 'language' ? configuration.files : undefined);
    if (owners === undefined) return paths;
    const isCovered = buildCoveredFileMatcher(owners, { ...scope, path: scopePath });
    return stripIgnoredFiles(
        paths.filter((path) => isCovered(buildFileFromPath(path))).map((path) => ({ path })),
        check,
        scope,
    ).files.map((file) => file.path);
}

function listToolFiles(
    planned: PlannedScope,
    scopeCheck: ScopeCheck,
    { files, scopePath }: { files: TrackedFile[]; scopePath: string },
): TrackedFile[] {
    const { check } = scopeCheck;
    const hasFileList = check.command?.some((argument) => FILES_PLACEHOLDER.test(argument)) === true;
    let selected = files;
    if (check.runs === 'files') selected = listNarrowedFiles(planned, scopeCheck, files);
    else if (hasFileList) selected = listProjectMatches(planned.scope, scopeCheck, { scopeFiles: files, scopePath });
    const readable = selected.filter((file) => isReadableFile(planned.session, check, file));
    return check.command === undefined ? readable : readable.filter((file) => !file.tags.includes('symlink'));
}

function addNarrowedLinks(
    { narrowedPaths, session }: PlannedScope,
    check: Check,
    selection: Pick<PlannedCheck, 'files' | 'triggerPaths' | 'skip'>,
): Pick<PlannedCheck, 'files' | 'triggerPaths' | 'skip' | 'narrowedLinks'> {
    if (narrowedPaths === undefined || check.symlink_files !== true) return selection;
    const narrowedLinks = session.repository.index
        .filter(({ path, mode }) => mode === SYMLINK_MODE && narrowedPaths.has(path))
        .map(({ path }) => path);
    return { ...selection, triggerPaths: [...selection.triggerPaths, ...narrowedLinks], narrowedLinks };
}

export function getMaxFileBytes(scopes: Scope[], path: string): number {
    return getTable(selectScope(path, scopes).settings, 'repository').max_file_kilobytes * BYTES_PER_KILOBYTE;
}

/**
Tell whether a check reads a file. A check skips a file over `repository.max_file_kilobytes`, unless it reads large
files, and a text file that is not UTF-8. A check that reads binary files reads every file.
*/
export function isReadableFile(
    session: Pick<SessionBase, 'scopes' | 'cache'>,
    check: Check,
    file: TrackedFile,
): boolean {
    if (check.binary_files === true) return true;
    if (check.large_files !== true && file.size > getMaxFileBytes(session.scopes, file.path)) return false;
    return !file.tags.includes('text') || file.tags.includes('symlink') || isUtf8File(session.cache, file.path);
}

/**
Tell whether one of the [[ignore]] records that listIgnores selects for a check accepts a finding of that check. A
record accepts it when it names its rule, its fingerprint, or no rule, and a path of its file or no path. A finding
with no file, such as a failure of the whole check, matches no path, so only a record with no paths accepts it.
*/
export function isAcceptedFinding(
    records: readonly IgnoreRecord[],
    finding: Pick<Finding, 'file' | 'rule' | 'fingerprint'>,
): boolean {
    return records.some(
        (record) =>
            [undefined, finding.rule, finding.fingerprint].includes(record.rule) &&
            (record.paths === undefined || (finding.file !== '' && buildPathMatcher(record.paths)(finding.file))),
    );
}

/**
Tell whether an ignore keeps a file out of the checks that it applies to: the ignore has paths and no rule, and it
accepts the file through the matcher of the findings filter. Each ignore matches alone, so a path that starts with `!`
puts files back only for its own ignore.
*/
export function isIgnoredFile(ignore: IgnoreRecord, path: string): boolean {
    return ignore.paths !== undefined && isAcceptedFinding([ignore], { file: path });
}

/**
Drop the files that an ignore keeps out of this check.
*/
export function stripIgnoredFiles<File extends Pick<TrackedFile, 'path'>>(
    files: File[],
    check: Check,
    scope: Scope,
): { files: File[]; skip?: PlannedCheck['skip'] } {
    const ignores = listIgnores(scope.settings, check);
    const selected = files.filter((file) => !ignores.some((ignore) => isIgnoredFile(ignore, file.path)));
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
            (!narrowedPaths.has(SETTINGS_FILE) && narrowedPaths.values().every((path) => !isGspotPath(path))));
    return {
        narrowedFiles: isNarrowed ? files.filter((file) => narrowedPaths.has(file.path)) : undefined,
        scopeFiles: new Map(),
        ownFiles: new Map(),
    };
}

/**
Build the test of whether a planned check reads a file. A check that runs per scope leaves out the files of its child
scopes, and the files table of the check, or else of its configuration, selects among the rest. A check with no files
table, or with an empty one, reads every file.
*/
export function buildCheckedFileMatcher(
    scopes: Scope[],
    planned: PlannedCheck,
): (file: Pick<TrackedFile, 'path' | 'tags' | 'kind'>) => boolean {
    const table = planned.check.files ?? planned.configuration?.files;
    const children =
        planned.check.runs === 'scope'
            ? listNestedScopes(
                  scopes.map(({ path }) => path),
                  planned.scope.path,
              )
            : [];
    const isEveryFile =
        table === undefined ||
        [table.extensions, table.filenames, table.paths, table.tags, table.languages].every((values) =>
            Array.isArray(values) ? values.length === 0 : !values,
        );
    const isCovered = isEveryFile ? undefined : buildCoveredFileMatcher(table, planned.scope);
    return (file) => isOutsideChildScopes(file.path, children) && (isCovered === undefined || isCovered(file));
}

export function listCheckedFiles(scopes: Scope[], planned: PlannedCheck): TrackedFile[] {
    const isChecked = buildCheckedFileMatcher(scopes, planned);
    return planned.files.filter((file) => isChecked(file));
}

/**
List the tracked files that a check plans for its folder and gives to no tool: a file over
`repository.max_file_kilobytes`, and a text file that is not UTF-8. A build that runs in a copy imports such files, so
the copy holds them. A check that runs per file plans only the files that its tool reads.
*/
export function listUnreadFiles(
    session: Pick<SessionBase, 'scopes' | 'cache' | 'repository'>,
    { check, scope }: Pick<PlannedCheck, 'check' | 'scope'>,
): TrackedFile[] {
    if (check.runs === 'files') return [];
    const scopePath = isRepositoryRun(check) ? '' : scope.path;
    const children =
        check.runs === 'scope'
            ? listNestedScopes(
                  session.scopes.map(({ path }) => path),
                  scopePath,
              )
            : [];
    return session.repository.files.filter(
        (file) =>
            isInScope(file.path, scopePath) &&
            isOutsideChildScopes(file.path, children) &&
            !isReadableFile(session, check, file),
    );
}

/**
Select the files and deleted trigger paths of a planned check. A check that runs once or per scope plans every file of
its scope, apart from a check whose command takes `{files}`: that tool reads only the files that the check covers.
*/
export function selectCheckFiles(
    planned: PlannedScope,
    scopeCheck: ScopeCheck,
): Pick<PlannedCheck, 'files' | 'triggerPaths' | 'skip' | 'narrowedLinks'> {
    const { scope, children } = planned;
    const { check, configuration } = scopeCheck;
    const scopePath = isRepositoryRun(check) ? '' : scope.path;
    const triggerPaths = listDeletedTriggers(planned, scopeCheck, scopePath);
    const isKeepingChildScopes = check.runs !== 'files' || isRootOnlyCheck(configuration, check);
    let files =
        triggerPaths.length === 0
            ? listRunFiles(planned, scopeCheck, scopePath)
            : listScopeFiles(planned, scopePath, check.runs);
    files = listToolFiles(planned, scopeCheck, { files, scopePath });
    if (!isKeepingChildScopes) files = files.filter((file) => isOutsideChildScopes(file.path, children));
    const unreadablePaths = check.binary_files === true ? planned.session.repository.unreadablePaths : [];
    return addNarrowedLinks(planned, check, {
        ...stripIgnoredFiles(files, check, scope),
        triggerPaths: [...triggerPaths, ...unreadablePaths],
    });
}

export function listCheckFiles(planned: Pick<PlannedCheck, 'scope' | 'files'>, checkId: string): TrackedFile[] {
    return planned.scope.configurations.flatMap((configuration) =>
        configuration.checks
            .filter((check) => check.id === checkId)
            .flatMap((check) => listCoveredFiles(check.files ?? configuration.files, planned.files, planned.scope)),
    );
}

/**
Tell whether a check covers one of the given files, before ignores and narrowing, as a run selects them. A check of
commit messages or of pushed history reads commits, and a command check from gspot.toml names its own program, so
these always count.
*/
export function hasFilesToCheck(files: TrackedFile[], { scope, check, configuration }: ScopeCheck): boolean {
    if (configuration === undefined || check.stage === 'message' || check.runs === 'history') return true;
    const scopePath = isRepositoryRun(check) ? '' : scope.path;
    const scopeFiles = files.filter((file) => isInScope(file.path, scopePath));
    const matches =
        check.runs === 'files'
            ? listCheckFiles({ scope, files: scopeFiles }, check.id)
            : listProjectMatches(scope, { check, configuration }, { scopeFiles, scopePath });
    return matches.length > 0;
}
