import { realpathSync } from 'node:fs';
import { remember } from '#cli/system/cache.ts';
import { sep, join, relative } from 'node:path';
import type { Session } from '#cli/types/tools.ts';
import { GSPOT_CHECK } from '#cli/config/manifests.ts';
import { buildArgumentPath } from '#cli/system/paths.ts';
import { UNQUOTED_ARGUMENT } from '#cli/config/system.ts';
import { buildPathIgnores } from '#cli/settings/tables.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import { findSettingLine } from '#cli/settings/toml/text.ts';
import { readTrackedText } from '#cli/system/files/reads.ts';
import { SETTINGS_FILE } from '#cli/config/repository/files.ts';
import { parseTomlSyntax } from '#cli/parsers/formats/toml/syntax.ts';
import { listConflictedPaths } from '#cli/repository/files/conflicts.ts';
import { listRootPrefixes, stripRootPrefixes } from '#cli/engine/outputs/paths.ts';
import type { Run, Finding, CheckResult, CheckSession, PlannedCheck, RunSelection } from '#cli/types/engine.ts';

import {
    FIX_FLAG,
    BASE_FLAG,
    HOOK_FLAG,
    ONLY_FLAG,
    STAGED_FLAG,
    RAN_STATUSES,
    FAILED_STATUSES,
    SHORT_HASH_LENGTH,
    STALE_IGNORE_RULE,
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

/**
Drop the findings that an ignore covers. Each ignore that hid a finding by its fingerprint joins the hiding ignores of
the run, which the stale-ignore findings read.
*/
function removeIgnoredFindings(run: Run, planned: PlannedCheck, result: CheckResult): CheckResult {
    const listIgnores = buildPathIgnores(planned.scope.settings, planned.check);
    const isWritten = buildWrittenPathMatcher(run, planned, result);
    const kept = result.findings.filter((finding) => {
        if (isWritten(finding.file)) return false;
        const ignores = listIgnores(finding.file);
        for (const record of ignores)
            if (finding.fingerprint !== undefined && record.rule === finding.fingerprint) run.hidingIgnores.add(record);
        return !ignores.some((record) => [undefined, finding.rule, finding.fingerprint].includes(record.rule));
    });
    if (!RAN_STATUSES.has(result.status)) return { ...result, findings: kept };
    return { ...result, findings: kept, status: kept.length > 0 ? 'failed' : 'passed' };
}

function removeOutsideFindings(result: CheckResult, run: Run): CheckResult {
    const { options, session } = run;
    if (options.paths === undefined) return result;
    const named = options.pathArguments.map((path) => buildArgumentPath(session.workTree, options.cwd, path));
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
        const relativePath = relative(run.options.cwd, join(run.session.workTree, file));
        const cwdRelativePath = (sep === '/' ? relativePath : relativePath.split(sep).join('/')) || '.';
        const dashSafePath = cwdRelativePath.startsWith('-') ? `./${cwdRelativePath}` : cwdRelativePath;
        return UNQUOTED_ARGUMENT.test(dashSafePath) ? dashSafePath : `'${dashSafePath.replaceAll("'", "'\"'\"'")}'`;
    });
    return { fixCommand: [...command, ...paths].join(' ') };
}

function normalizeResultPaths(session: Session, result: CheckResult): CheckResult {
    let restored = result;
    if (session.root !== session.workTree) {
        const roots = new Set([session.root, realpathSync(session.root)]);
        for (const root of roots) restored = restoreCommandPaths(restored, root, session.workTree);
    }
    const { note } = restored;
    if (note === undefined) return restored;
    return {
        ...restored,
        note: stripRootPrefixes(
            note,
            listRootPrefixes(sep === '/' ? session.workTree : session.workTree.split(sep).join('/')),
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

function buildRerunCommands(run: Run, result: CheckResult): Pick<CheckResult, 'fixCommand' | 'rerun'> {
    let scopeArgument: string | undefined;
    if (result.scope !== '') {
        // The path starts from the folder where gspot runs, and `.` names that folder, so the command finds the scope
        // when the user runs it there.
        const relativePath = relative(run.options.cwd, join(run.session.workTree, result.scope));
        scopeArgument = (sep === '/' ? relativePath : relativePath.split(sep).join('/')) || '.';
    }
    return { ...findFixCommand(run, result), rerun: formatRerunCommand(result.check, scopeArgument, run.options) };
}

/**
List a stale-ignore finding for each ignore of a check whose rule has the shape of a fingerprint of the check and hid no
finding in any scope, once every scope of the check ran.
*/
function listStaleIgnoreFindings(run: Run, planned: PlannedCheck, results: readonly CheckResult[]): Finding[] {
    const { session } = run;
    const { id } = planned.check;
    const pattern = run.codes.get(id)?.fingerprint;
    if (pattern === undefined || results.some(({ check, status }) => check === id && !RAN_STATUSES.has(status)))
        return [];
    const stale = session.settings.ignore
        .entries()
        .flatMap(([index, record]) =>
            record.check === id &&
            record.rule !== undefined &&
            pattern.test(record.rule) &&
            !run.hidingIgnores.has(record)
                ? [{ index, rule: record.rule }]
                : [],
        )
        .toArray();
    if (stale.length === 0) return [];
    const syntax = parseTomlSyntax(readTrackedText(session.cache, SETTINGS_FILE), session.settings.written);
    return stale.map(({ index, rule }) => {
        const quotedRule = UNQUOTED_ARGUMENT.test(rule) ? rule : `'${rule.replaceAll("'", "'\"'\"'")}'`;
        return {
            check: id,
            file: SETTINGS_FILE,
            line: findSettingLine(syntax, ['ignore', index]),
            rule: STALE_IGNORE_RULE,
            message: `The ignore of ${id} for ${rule} hides no finding. Remove it with gspot unignore ${id} --rule ${quotedRule}.`,
            fixable: false,
        };
    });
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
    return { ...result, ...buildRerunCommands(run, result) };
}

/**
Add to the first result of each check with fingerprints a stale-ignore finding for each ignore of the check that hid no
finding, unless an ignore of the check covers gspot.toml. Only a whole run shows that: a run of some paths drops the
findings of the other files before the ignores read them, and a canceled run stops checks early.
*/
export function addStaleIgnoreFindings(run: Run, active: PlannedCheck[], results: CheckResult[]): CheckResult[] {
    const { options, session } = run;
    if (options.paths !== undefined || options.selection?.paths !== undefined || session.cancelSignal?.aborted === true)
        return results;
    return results.map((result, index) => {
        const planned = active.find(({ check }) => check.id === result.check);
        if (planned === undefined || results.findIndex(({ check }) => check === result.check) !== index) return result;
        const { findings: stale } = removeIgnoredFindings(run, planned, {
            ...result,
            findings: listStaleIgnoreFindings(run, planned, results),
        });
        if (stale.length === 0) return result;
        const failed = { ...result, status: 'failed' as const, findings: [...result.findings, ...stale] };
        return { ...failed, ...buildRerunCommands(run, failed) };
    });
}
