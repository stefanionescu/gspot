import { GspotError } from '#cli/system/errors.ts';
import type { Session } from '#cli/types/tools.ts';
import { openSession } from '#cli/engine/session.ts';
import { printWarning } from '#cli/system/terminal.ts';
import type { Settings } from '#cli/types/settings.ts';
import { runCheckPlan } from '#cli/engine/run/checks.ts';
import type { CommandResult } from '#cli/types/system.ts';
import { printProgress } from '#cli/engine/run/progress.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { findSettingsSkip } from '#cli/engine/plan/skips.ts';
import { assertCheckSelected } from '#cli/settings/scopes.ts';
import { formatRunReport } from '#cli/commands/check/report.ts';
import { readHookStatus } from '#cli/tools/installers/hooks.ts';
import { isInFolder, buildArgumentPath } from '#cli/system/paths.ts';
import { listProgramPaths } from '#cli/system/processes/programs.ts';
import { selectCheckCode } from '#cli/configurations/check-registry.ts';
import { readChangedPaths } from '#cli/repository/revisions/changes.ts';
import { formatFixes, printFailedFixers } from '#cli/commands/check/fixes.ts';
import { CHECK_LIST_SYNTAX, MISSING_HOOKS_MESSAGE } from '#cli/config/commands/check.ts';
import type { CheckOptions, ReportOptions, RevisionSource } from '#cli/types/commands.ts';
import type { RunReport, RunResult, RunOptions, RunSelection } from '#cli/types/engine.ts';
import { shipped, findCheck, listChecksById, assertCheckExists } from '#cli/manifests/checks.ts';

function listMatchingFiles(session: Session, cwd: string, path: string, files: string[]): string[] {
    const selector = buildArgumentPath(session.workTree, cwd, path);
    const matches = files.filter((file) => isInFolder(file, selector));
    if (matches.length > 0) return matches;
    shipped.checks ??= listChecksById(readConfigurations().values());
    const isCheck = [...shipped.checks.keys(), ...Object.keys(session.settings.commandChecks)].includes(path);
    const listSyntax = isCheck ? CHECK_LIST_SYNTAX : '';
    throw new GspotError('arguments', `Path ${path} matches no repository files.${listSyntax}`);
}

function selectArgumentPaths(session: Session, options: CheckOptions, changed: string[]): string[] {
    if (options.paths.length === 0) return [];
    const files = [...new Set([...session.repository.files.map((file) => file.path), ...changed])];
    const selected = new Set(options.paths.flatMap((path) => listMatchingFiles(session, options.cwd, path, files)));
    return [...selected];
}

function buildRunOptions(
    session: Session,
    options: CheckOptions,
    run: { selection: RunSelection; started: Date | undefined },
): RunOptions {
    const { selection, started } = run;
    const paths = selectArgumentPaths(session, options, selection.paths ?? []);
    return {
        selectCheckCode,
        generation: CHECK_GENERATION,
        cwd: options.cwd,
        pathArguments: options.paths,
        stage: options.stage,
        fix: options.fix,
        verbose: options.verbose,
        onProgress: printProgress,
        only: options.only,
        skip: options.skip,
        paths: paths.length === 0 ? undefined : paths,
        selection,
        started,
    };
}

function formatLevelNote(id: string, report: RunReport, session: Session): string {
    const { level } = session.settings;
    return report.checks.some(({ check, status }) => check === id && (status === 'missing' || status === 'error'))
        ? `${id} is off at level ${level}, so gspot install leaves out its files. To run it, run gspot set level all.`
        : `${id}: --only allows this check to run here; it stays off in hooks at level ${level}.`;
}

function assertNamedChecks(session: Session, options: CheckOptions): void {
    const { commandChecks } = session.settings;
    const { skip = [], only = [] } = options;
    assertHookChecks(options, commandChecks);
    for (const id of skip) assertCheckExists(id, commandChecks);
    for (const id of only) {
        assertCheckExists(id, commandChecks);
        assertCheckSelected(session, id);
    }
}

function listLevelSkippedChecks(session: Session, { only = [] }: Pick<CheckOptions, 'only'>): string[] {
    const selected = session.scopes.flatMap((scope) =>
        scope.configurations.flatMap((configuration) => configuration.checks.map((check) => ({ check, scope }))),
    );
    return only.filter((id) => {
        const match = selected.find(({ check }) => check.id === id);
        return match !== undefined && findSettingsSkip(session.settings, match.scope, match.check)?.cause === 'level';
    });
}

async function warnMissingHooks(session: Session, revision: RevisionSource | undefined): Promise<void> {
    if (revision?.selection.content === 'commit') return;
    const hooks = await readHookStatus(session, { root: session.workTree });
    if (hooks.ready) return;
    const lines = hooks.lines ?? [MISSING_HOOKS_MESSAGE];
    for (const line of lines) printWarning(line);
}

function formatTreeReport(
    session: Session,
    { report, fixes }: RunResult,
    { verbose, canceled }: ReportOptions & { canceled: boolean },
): string {
    const { name, command } = session.startRunner;
    // mise exec puts gspot on the PATH of this run only, so finding it there says nothing about the terminal of the user.
    const isOnPath = name !== 'mise' && listProgramPaths('gspot')[0] !== undefined;
    const reportText = formatRunReport(report, { verbose, canceled, startCommand: isOnPath ? undefined : command });
    return fixes ? `${formatFixes(fixes).join('\n')}\n${reportText}` : reportText;
}

async function readSelection(
    session: Session,
    options: CheckOptions,
    cancelSignal: AbortSignal,
): Promise<{ selection: RunSelection; note?: string }> {
    if (options.messageFile !== undefined)
        return {
            selection: {
                content: 'message',
                messageFile: options.messageFile,
                messageArgument: options.messageArgument,
            },
        };
    if (options.base === undefined) return { selection: { content: 'working-tree' } };
    const changed = await readChangedPaths(session.root, options.base, cancelSignal);
    const note = changed.note === undefined ? {} : { note: changed.note };
    if (changed.paths === undefined) return { selection: { content: 'working-tree', shallow: true }, ...note };
    const { reference, paths, commits, range } = changed;
    return { selection: { content: 'working-tree', reference, base: reference, paths, commits, range }, ...note };
}

function addMissingToolsNote(report: RunReport, revision: RevisionSource | undefined): void {
    const note = revision?.missingToolsNote;
    if (note === undefined) return;
    if (report.checks.some(({ status }) => status === 'missing')) report.notes.push(note);
}

export function assertHookChecks(options: CheckOptions, commandChecks?: Settings['commandChecks']): void {
    if (options.hook === undefined || options.only === undefined) return;
    for (const id of options.only) {
        const selected = findCheck(id, commandChecks);
        if (selected !== undefined && selected.check.stage !== options.stage)
            throw new GspotError(
                'arguments',
                `${id} runs at the ${selected.check.stage} stage. It cannot run with --hook ${options.hook}. Leave out --hook to run it directly.`,
            );
    }
}

export async function runTreeCheck(
    treeFolder: string,
    options: CheckOptions,
    cancelSignal: AbortSignal,
    revision?: RevisionSource,
): Promise<CommandResult<RunReport>> {
    const started = revision?.selection.content === 'index' ? revision.started : new Date();
    using session = await openSession(treeFolder, {
        workTree: treeFolder,
        ...revision?.session,
        ...options.session,
        cancelSignal,
    });
    assertNamedChecks(session, options);
    const onlyNotes = listLevelSkippedChecks(session, options);
    const { selection, note } =
        revision === undefined
            ? await readSelection(session, options, cancelSignal)
            : { selection: revision.selection, note: revision.dependencyNote };
    await warnMissingHooks(session, revision);
    const result = await runCheckPlan(session, buildRunOptions(session, options, { selection, started }));
    if (result.fixes !== undefined) printFailedFixers(result.fixes, { verbose: options.verbose });
    if (note !== undefined) result.report.notes.push(note);
    addMissingToolsNote(result.report, revision);
    result.report.notes.push(...onlyNotes.map((id) => formatLevelNote(id, result.report, session)));
    const text = formatTreeReport(session, result, { verbose: options.verbose, canceled: cancelSignal.aborted });
    return { text, json: result.report, exitCode: result.report.exitCode };
}
