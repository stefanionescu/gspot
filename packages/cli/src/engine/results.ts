import { realpathSync } from 'node:fs';
import { remember } from '#cli/system/cache.ts';
import { sep, join, relative } from 'node:path';
import type { Session } from '#cli/types/tools.ts';
import { GSPOT_CHECK } from '#cli/config/manifests.ts';
import { buildArgumentPath } from '#cli/system/paths.ts';
import { UNQUOTED_ARGUMENT } from '#cli/config/system.ts';
import { buildPathIgnores } from '#cli/settings/tables.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import { listConflictedPaths } from '#cli/repository/files/conflicts.ts';
import { listRootPrefixes, stripRootPrefixes } from '#cli/engine/outputs/paths.ts';
import type { Run, CheckResult, CheckSession, PlannedCheck, RunSelection } from '#cli/types/engine.ts';

import {
    FIX_FLAG,
    BASE_FLAG,
    HOOK_FLAG,
    ONLY_FLAG,
    STAGED_FLAG,
    RAN_STATUSES,
    FAILED_STATUSES,
    SHORT_HASH_LENGTH,
    GSPOT_CHECK_PREFIX,
    INCOMPLETE_STATUSES,
} from '#cli/config/engine.ts';

const WRITTEN_FILES = Symbol('written files');

function listSelectionArguments(selection: RunSelection): string[] {
    const base = selection.content === 'commit' ? selection.base?.slice(0, SHORT_HASH_LENGTH) : selection.base;
    const words =
        base === undefined
            ? []
            : [BASE_FLAG, UNQUOTED_ARGUMENT.test(base) ? base : `'${base.replaceAll("'", "'\"'\"'")}'`];
    if (selection.messageArgument !== undefined)
        words.push(
            HOOK_FLAG,
            'commit-msg',
            '--',
            UNQUOTED_ARGUMENT.test(selection.messageArgument)
                ? selection.messageArgument
                : `'${selection.messageArgument.replaceAll("'", "'\"'\"'")}'`,
        );
    if (selection.content === 'index') words.push(STAGED_FLAG);
    return words;
}

/**
Match the paths that gspot writes, whose findings a check drops. A check of gspot reads them, and a secret scan reports
a key placed in them by hand, so both match nothing.
*/
function buildWrittenPathMatcher(run: Run, planned: PlannedCheck, result: CheckResult): (path: string) => boolean {
    const { session } = run;
    if (
        result.findings.length === 0 ||
        planned.check.id.startsWith(GSPOT_CHECK_PREFIX) ||
        planned.check.secret_scan === true
    )
        return () => false;
    return remember(session.cache, WRITTEN_FILES, session.root, () =>
        buildPathMatcher(session.generation.listWrittenGlobs(session)),
    );
}

function removeIgnoredFindings(run: Run, planned: PlannedCheck, result: CheckResult): CheckResult {
    const listIgnores = buildPathIgnores(planned.scope.settings, planned.check);
    const isWritten = buildWrittenPathMatcher(run, planned, result);
    const kept = result.findings.filter(
        (finding) =>
            !isWritten(finding.file) &&
            !listIgnores(finding.file).some((record) =>
                [undefined, finding.rule, finding.fingerprint].includes(record.rule),
            ),
    );
    if (!RAN_STATUSES.has(result.status)) return { ...result, findings: kept };
    return { ...result, findings: kept, status: kept.length > 0 ? 'failed' : 'passed' };
}

function removeOutsideFindings(result: CheckResult, run: Run): CheckResult {
    const { options, session } = run;
    if (options.paths === undefined) return result;
    const named = options.pathArguments.map((path) => buildArgumentPath(session.toolsRoot, options.cwd, path));
    return {
        ...result,
        findings: result.findings.filter(
            ({ file }) =>
                file === '' || named.some((path) => path === '' || file === path || file.startsWith(`${path}/`)),
        ),
    };
}

function findFixCommand(run: Run, result: CheckResult): Pick<CheckResult, 'fixCommand'> {
    const { options, session } = run;
    if (options.fix) return {};
    const listed = session.repository.paths;
    const fixable = [
        ...new Set(
            result.findings.filter((finding) => finding.fixable && listed.has(finding.file)).map(({ file }) => file),
        ),
    ];
    const conflicted = new Set(listConflictedPaths(session.root, fixable));
    const files = new Set(fixable.filter((file) => !conflicted.has(file)));
    if (files.size === 0) return {};
    const command = [
        GSPOT_CHECK,
        FIX_FLAG,
        ONLY_FLAG,
        UNQUOTED_ARGUMENT.test(result.check) ? result.check : `'${result.check.replaceAll("'", "'\"'\"'")}'`,
    ];
    const isEveryFileChecked = options.paths === undefined && options.selection?.paths === undefined;
    if (isEveryFileChecked && result.findings.every(({ file }) => files.has(file)))
        return { fixCommand: command.join(' ') };
    const paths = [...files].map((file) => {
        // The path starts from the folder where gspot runs, and `.` names that folder, so the command finds the file
        // when the user runs it there.
        const relativePath = relative(run.options.cwd, join(run.session.toolsRoot, file));
        const cwdRelativePath = (sep === '/' ? relativePath : relativePath.split(sep).join('/')) || '.';
        const dashSafePath = cwdRelativePath.startsWith('-') ? `./${cwdRelativePath}` : cwdRelativePath;
        return UNQUOTED_ARGUMENT.test(dashSafePath) ? dashSafePath : `'${dashSafePath.replaceAll("'", "'\"'\"'")}'`;
    });
    return { fixCommand: [...command, ...paths].join(' ') };
}

function normalizeResultPaths(session: Session, result: CheckResult): CheckResult {
    let restored = result;
    if (session.root !== session.toolsRoot) {
        const roots = new Set([session.root, realpathSync(session.root)]);
        for (const root of roots) restored = restoreCommandPaths(restored, root, session.toolsRoot);
    }
    const { note } = restored;
    if (note === undefined) return restored;
    return {
        ...restored,
        note: stripRootPrefixes(
            note,
            listRootPrefixes(sep === '/' ? session.toolsRoot : session.toolsRoot.split(sep).join('/')),
        ),
    };
}

function formatRerunCommand(
    checkId: string,
    scopeArgument: string | undefined,
    options: Pick<Run['options'], 'pathArguments' | 'selection'>,
): string {
    const { pathArguments: paths, selection = { content: 'working-tree' } } = options;
    const isScopeTarget = scopeArgument !== undefined && selection.messageFile === undefined && paths.length === 0;
    const targets = isScopeTarget ? [scopeArgument] : paths;
    const words = [
        GSPOT_CHECK,
        ...targets.map((path) => {
            const dashSafePath = path.startsWith('-') ? `./${path}` : path;
            return UNQUOTED_ARGUMENT.test(dashSafePath) ? dashSafePath : `'${dashSafePath.replaceAll("'", "'\"'\"'")}'`;
        }),
        ONLY_FLAG,
        UNQUOTED_ARGUMENT.test(checkId) ? checkId : `'${checkId.replaceAll("'", "'\"'\"'")}'`,
        ...listSelectionArguments(selection),
    ];
    return words.join(' ');
}

export function measureSpan(start: number | undefined): Pick<CheckResult, 'duration' | 'span'> {
    const end = performance.now();
    const begin = start ?? end;
    return { duration: Math.round(end - begin), span: { start: begin, end } };
}

/**
Merge repeated runs of one check. Keep their findings and the base file count. Runs that overlap count once, so the
duration is the wall time from the first start to the last end.

@param merged the results collected so far.
@returns the combined result, with a missing-tool or process failure when the next run stops.
*/
export function mergeCheckResults(merged: CheckResult, next: CheckResult): CheckResult {
    const isStopped = INCOMPLETE_STATUSES.has(next.status);
    const status = merged.status === 'failed' || next.status === 'failed' ? 'failed' : merged.status;
    const spans = [merged.span, next.span].filter((span) => span !== undefined);
    const span =
        spans.length === 0
            ? undefined
            : {
                  start: Math.min(...spans.map(({ start }) => start)),
                  end: Math.max(...spans.map(({ end }) => end)),
              };
    return {
        ...merged,
        findings: [...merged.findings, ...next.findings],
        duration: span === undefined ? merged.duration + next.duration : Math.round(span.end - span.start),
        ...(span !== undefined && { span }),
        status: isStopped ? next.status : status,
        ...(isStopped && { note: next.note, command: next.command, missing: next.missing }),
    };
}

/**
Keep the findings in the files that the repository lists, for a tool that walks the disk past what Git tracks. A tool
may name a file in decomposed Unicode, as macOS returns it from the disk. A finding whose name Git lists keeps it, and
one whose name Git does not list takes the listed name with the same composed form.
*/
export function keepListedFindings(session: CheckSession, result: CheckResult): CheckResult {
    const listed = session.repository.paths;
    const listedByForm = new Map([...listed].map((path) => [path.normalize('NFC'), path]));
    return {
        ...result,
        findings: result.findings.flatMap((finding) => {
            const file = listed.has(finding.file) ? finding.file : listedByForm.get(finding.file.normalize('NFC'));
            return file === undefined ? [] : [{ ...finding, file }];
        }),
    };
}

export function restoreCommandPaths(result: CheckResult, copyRoot: string, sourceRoot: string): CheckResult {
    const { command, note } = result;
    return {
        ...result,
        ...(command !== undefined && {
            command: command.map((argument) => argument.replaceAll(copyRoot, () => sourceRoot)),
        }),
        ...(note !== undefined && { note: note.replaceAll(copyRoot, () => sourceRoot) }),
    };
}

export function finishResult(run: Run, planned: PlannedCheck, ran: CheckResult): CheckResult {
    const result = normalizeResultPaths(
        run.session,
        removeIgnoredFindings(run, planned, removeOutsideFindings(ran, run)),
    );
    if (!FAILED_STATUSES.has(result.status) || run.session.cancelSignal?.aborted === true) return result;
    let scopeArgument: string | undefined;
    if (result.scope !== '') {
        // The path starts from the folder where gspot runs, and `.` names that folder, so the command finds the scope
        // when the user runs it there.
        const relativePath = relative(run.options.cwd, join(run.session.toolsRoot, result.scope));
        scopeArgument = (sep === '/' ? relativePath : relativePath.split(sep).join('/')) || '.';
    }
    return {
        ...result,
        ...findFixCommand(run, result),
        rerun: formatRerunCommand(result.check, scopeArgument, run.options),
    };
}
