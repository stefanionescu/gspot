import { readFileSync } from 'node:fs';
import { addAbortSignal } from 'node:stream';
import { isDeepStrictEqual } from 'node:util';
import { GspotError } from '#cli/system/errors.ts';
import { WHITESPACE_RUN } from '#cli/config/system.ts';
import { compareText } from '#cli/system/text/order.ts';
import { readHead } from '#cli/repository/revisions/files.ts';
import { SETTINGS_FILE } from '#cli/config/repository/files.ts';
import { HASH_PATTERN, TRAILING_NEWLINE, GIT_PATH_ARGUMENTS } from '#cli/config/repository/git.ts';
import { runGit, readGitText, readGitLines, readGitPaths, buildGitError } from '#cli/repository/git/run.ts';

import {
    readMergeBase,
    listRemoteRefs,
    readDefaultRef,
    findRemoteDefaultBranch,
} from '#cli/repository/revisions/changes.ts';
import type {
    PushLine,
    Comparison,
    PushSearch,
    PushRevision,
    PushBaseSearch,
    PushedRevisions,
} from '#cli/types/repository.ts';
import {
    NOT_FLAG,
    ABSENT_HASH,
    PEEL_SUFFIX,
    TREE_SUFFIX,
    REMOTES_FLAG,
    BRANCHES_PREFIX,
    COMMIT_FIELD_END,
    DEFAULT_BRANCHES,
    NO_CHANGES_CAUSE,
    NON_COMMIT_CAUSE,
    COMMIT_RECORD_END,
    GIT_LOG_ARGUMENTS,
    DELETED_REF_CAUSE,
    NO_SETTINGS_CAUSE,
    FORCE_PUSH_MESSAGE,
    GIT_PEEL_ARGUMENTS,
    GIT_TREE_ARGUMENTS,
    PUSH_INPUT_MESSAGE,
    GIT_REMOTE_ARGUMENTS,
    PEEL_FAILURE_MESSAGE,
    GIT_SHALLOW_ARGUMENTS,
    GIT_REV_LIST_ARGUMENTS,
    UNFETCHED_PUSH_MESSAGE,
    GIT_DIFF_NAMES_ARGUMENTS,
    GIT_TREE_NAMES_ARGUMENTS,
    GIT_IS_ANCESTOR_ARGUMENTS,
    GIT_ROOT_COMMITS_ARGUMENTS,
    INVALID_PUSH_INPUT_MESSAGE,
    UNREADABLE_MESSAGES_MESSAGE,
    GIT_COMMIT_MESSAGE_ARGUMENTS,
    MISSING_PUSH_REVISION_MESSAGE,
} from '#cli/config/repository/revisions.ts';

function parsePushLine(line: string): PushLine {
    const [localRef, localHash, remoteRef, remoteHash, ...verbatim] = line.trim().split(WHITESPACE_RUN);
    const hasRefs = verbatim.length === 0 && localRef !== undefined && remoteRef !== undefined;
    if (
        !hasRefs ||
        localHash === undefined ||
        remoteHash === undefined ||
        [localHash, remoteHash].some((hash) => !HASH_PATTERN.test(hash)) ||
        localHash.length !== remoteHash.length
    )
        throw new GspotError('git', INVALID_PUSH_INPUT_MESSAGE);
    return { localRef, localHash, remoteRef, remoteHash };
}

function assertCommitPresent(commits: PushSearch['commits'], hash: string): void {
    if (!commits.has(hash))
        throw new GspotError(
            'git',
            MISSING_PUSH_REVISION_MESSAGE.replace('{hash}', () => hash),
        );
}

async function readPeeledCommits(
    root: string,
    lines: PushLine[],
    cancelSignal?: AbortSignal,
): Promise<Map<string, string | undefined>> {
    const hashes = [
        ...new Set(
            lines
                .filter((line) => !ABSENT_HASH.test(line.localHash))
                .flatMap((line) => [line.localHash, line.remoteHash].filter((hash) => !ABSENT_HASH.test(hash))),
        ),
    ];
    if (hashes.length === 0) return new Map();
    const responses = await readGitLines(root, GIT_PEEL_ARGUMENTS, {
        cancelSignal,
        stdin: hashes.map((hash) => `${hash}${PEEL_SUFFIX}\n`).join(''),
    });
    if (responses.length !== hashes.length) throw new GspotError('git', PEEL_FAILURE_MESSAGE);
    return new Map(
        hashes.flatMap((requested, index): Array<[string, string | undefined]> => {
            const [hash, type] = (responses[index] as string).split(' ') as [string, string];
            return type === 'missing' ? [] : [[requested, type === 'commit' ? hash : undefined]];
        }),
    );
}

async function readShallowBoundaries(root: string, cancelSignal?: AbortSignal): Promise<Set<string>> {
    const pathLine = await readGitText(root, [...GIT_PATH_ARGUMENTS, 'shallow'], { cancelSignal });
    const path = pathLine.replace(TRAILING_NEWLINE, '');
    const text = readFileSync(path, 'utf8');
    return new Set(text.trim().split('\n'));
}

async function readComparison(search: PushSearch, line: PushLine, hash: string): Promise<Comparison> {
    const { root, cancelSignal, remoteRefs } = search;
    const { localRef, remoteHash } = line;
    if (!ABSENT_HASH.test(remoteHash) && search.commits.has(remoteHash)) {
        const previous = search.commits.get(remoteHash);
        if (previous === undefined)
            return {
                base: await readPushBase(root, { ref: localRef, hash, cancelSignal, remoteRefs }),
                changed: undefined,
                range: [hash],
            };
        const changed = await readGitPaths(root, [...GIT_DIFF_NAMES_ARGUMENTS, previous, hash, '--'], { cancelSignal });
        return { base: previous, changed, range: [hash, `^${previous}`] };
    }
    const range = [hash, NOT_FLAG, search.remote === undefined ? REMOTES_FLAG : `${REMOTES_FLAG}=${search.remote}`];
    const changed = await readGitPaths(root, [...GIT_LOG_ARGUMENTS, ...range, '--'], { cancelSignal });
    return { base: await readPushBase(root, { ref: localRef, hash, cancelSignal, remoteRefs }), changed, range };
}

async function buildRevision(search: PushSearch, line: PushLine, hash: string): Promise<PushRevision> {
    const { root, cancelSignal, boundaries } = search;
    const { base, changed, range } = await readComparison(search, line, hash);
    const history = await readGitLines(root, [...GIT_REV_LIST_ARGUMENTS, ...range, '--'], { cancelSignal });
    const tree = await readGitText(root, [...GIT_TREE_ARGUMENTS, `${hash}${TREE_SUFFIX}`], { cancelSignal });
    const selected = changed === undefined ? undefined : [...new Set(changed)].toSorted((a, b) => compareText(a, b));
    return {
        base,
        hash,
        tree: tree.trim(),
        refs: [line.localRef],
        commits: history,
        range,
        shallow: history.some((commit) => boundaries.has(commit)),
        ...(selected !== undefined && { paths: selected }),
    };
}

function addRevision(pushed: PushedRevisions, revision: PushRevision): void {
    const duplicate = pushed.revisions.find(
        (each) =>
            each.hash === revision.hash && each.base === revision.base && isDeepStrictEqual(each.paths, revision.paths),
    );
    if (duplicate === undefined) {
        pushed.revisions.push(revision);
        return;
    }
    duplicate.refs.push(...revision.refs);
    duplicate.shallow ||= revision.shallow;
    duplicate.commits = [...new Set([...duplicate.commits, ...revision.commits])];
}

function listDefaultBranches(remoteRefs: ReadonlyMap<string, string>, remote: string | undefined): string[] {
    const branch = remote === undefined ? undefined : findRemoteDefaultBranch(remoteRefs, remote);
    return (branch === undefined ? DEFAULT_BRANCHES : [branch]).map((name) => `${BRANCHES_PREFIX}${name}`);
}

async function assertFastForward(search: PushSearch, line: PushLine): Promise<void> {
    if (ABSENT_HASH.test(line.remoteHash)) return;
    const fill = (message: string): string =>
        message.replace('{ref}', () => line.remoteRef).replace('{hash}', () => line.remoteHash);
    if (!search.commits.has(line.remoteHash)) throw new GspotError('git', fill(UNFETCHED_PUSH_MESSAGE));
    const ancestry = await runGit(search.root, [...GIT_IS_ANCESTOR_ARGUMENTS, line.remoteHash, line.localHash], {
        cancelSignal: search.cancelSignal,
    });
    if (ancestry.code === 1) throw new GspotError('git', fill(FORCE_PUSH_MESSAGE));
    if (ancestry.code !== 0) throw buildGitError(GIT_IS_ANCESTOR_ARGUMENTS, ancestry);
}

async function addPushLine(search: PushSearch, pushed: PushedRevisions, line: PushLine): Promise<void> {
    if (ABSENT_HASH.test(line.localHash)) {
        pushed.skipped.push({ ref: line.remoteRef, hash: line.localHash, reason: DELETED_REF_CAUSE });
        return;
    }
    assertCommitPresent(search.commits, line.localHash);
    if (search.defaultBranches.includes(line.remoteRef)) await assertFastForward(search, line);
    const commit = search.commits.get(line.localHash);
    if (commit === undefined) {
        pushed.skipped.push({ ref: line.localRef, hash: line.localHash, reason: NON_COMMIT_CAUSE });
        return;
    }
    addRevision(pushed, await buildRevision(search, line, commit));
}

async function readPushBase(root: string, { ref, hash, cancelSignal, remoteRefs }: PushBaseSearch): Promise<string> {
    const compared = await readDefaultRef(root, ref, cancelSignal, remoteRefs);
    if (compared !== '') {
        const base = await readMergeBase(root, compared, hash, cancelSignal);
        if (base.hash !== undefined) return base.hash;
    }
    const roots = await readGitLines(root, [...GIT_ROOT_COMMITS_ARGUMENTS, hash], { cancelSignal });
    return roots.at(-1) as string;
}

/**
Read the ref lines that Git passes to a pre-push hook on stdin.
*/
export async function readPushInput(cancelSignal: AbortSignal): Promise<string> {
    cancelSignal.throwIfAborted();
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let input = '';
    try {
        for await (const chunk of addAbortSignal(cancelSignal, process.stdin) as AsyncIterable<Buffer>)
            input += decoder.decode(chunk, { stream: true });
        return input + decoder.decode();
    } catch (error) {
        cancelSignal.throwIfAborted();
        if (error instanceof TypeError) throw new GspotError('git', PUSH_INPUT_MESSAGE, { cause: error });
        throw error;
    }
}

export async function readPushedRevisions(
    root: string,
    input: string,
    remote?: string,
    cancelSignal?: AbortSignal,
): Promise<PushedRevisions> {
    const lines = input
        .split('\n')
        .filter((row) => row.trim() !== '')
        .map((line) => parsePushLine(line));
    const shallowAnswer = await readGitText(root, GIT_SHALLOW_ARGUMENTS, { cancelSignal });
    const isShallow = shallowAnswer.trim() === 'true';
    const remotes = remote === undefined ? [] : await readGitLines(root, GIT_REMOTE_ARGUMENTS, { cancelSignal });
    const remoteName = remotes.find((name) => name === remote);
    const remoteRefs = await listRemoteRefs(root, cancelSignal);
    const context: PushSearch = {
        root,
        cancelSignal,
        commits: await readPeeledCommits(root, lines, cancelSignal),
        remote: remoteName,
        remoteRefs,
        defaultBranches: listDefaultBranches(remoteRefs, remoteName),
        boundaries: isShallow ? await readShallowBoundaries(root, cancelSignal) : new Set<string>(),
    };
    const result: PushedRevisions = { revisions: [], skipped: [] };
    for (const line of lines) await addPushLine(context, result, line);
    return result;
}

export async function readPushedRange(root: string, cancelSignal?: AbortSignal): Promise<string[]> {
    if ((await readHead(root, cancelSignal)) === undefined) return [];
    const base = await readPushBase(root, { ref: 'HEAD', hash: 'HEAD', cancelSignal });
    return [`${base}..HEAD`];
}

/**
List the commits that the run selects, or the commits that a push sends when the run selects none.
*/
export async function readSelectedCommits(
    root: string,
    commits: string[] | undefined,
    cancelSignal?: AbortSignal,
): Promise<string[]> {
    if (commits !== undefined) return commits;
    const range = await readPushedRange(root, cancelSignal);
    return range.length === 0 ? [] : readGitLines(root, [...GIT_REV_LIST_ARGUMENTS, ...range, '--'], { cancelSignal });
}

/**
Read the full message of each commit, in the order of the commits.
*/
export async function readCommitMessages(
    root: string,
    commits: readonly string[],
    cancelSignal?: AbortSignal,
): Promise<Array<{ commit: string; message: string }>> {
    const result = await runGit(root, GIT_COMMIT_MESSAGE_ARGUMENTS, { stdin: `${commits.join('\n')}\n`, cancelSignal });
    if (result.code !== 0) throw buildGitError(GIT_COMMIT_MESSAGE_ARGUMENTS, result, UNREADABLE_MESSAGES_MESSAGE);
    return result.stdout
        .split(COMMIT_RECORD_END)
        .slice(0, commits.length)
        .map((record) => {
            const fieldEnd = record.indexOf(COMMIT_FIELD_END);
            return { commit: record.slice(0, fieldEnd), message: record.slice(fieldEnd + COMMIT_FIELD_END.length) };
        });
}

/**
Find why a pushed revision needs no check: it changes no path and sends no commit, or its tree holds no gspot.toml.
*/
export async function findPushSkipCause(
    root: string,
    revision: PushRevision,
    cancelSignal: AbortSignal,
): Promise<PushedRevisions['skipped'][number]['reason'] | undefined> {
    if (revision.paths?.length === 0 && revision.commits.length === 0) return NO_CHANGES_CAUSE;
    const settings = await readGitLines(root, [...GIT_TREE_NAMES_ARGUMENTS, revision.hash, '--', SETTINGS_FILE], {
        cancelSignal,
    });
    return settings.length === 0 ? NO_SETTINGS_CAUSE : undefined;
}
