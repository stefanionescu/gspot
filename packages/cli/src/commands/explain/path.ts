import { GspotError } from '#cli/system/errors.ts';
import type { Session } from '#cli/types/tools.ts';
import { selectScope } from '#cli/repository/scopes.ts';
import { buildArgumentPath } from '#cli/system/paths.ts';
import type { PlannedCheck } from '#cli/types/engine.ts';
import type { TrackedFile } from '#cli/types/repository.ts';
import { buildIgnoreMatcher } from '#cli/system/patterns.ts';
import { formatIgnoreCommand } from '#cli/settings/ignores.ts';
import { EVERY_CHECK } from '#cli/config/configurations/gspot.ts';
import { ROOT_SCOPE_MARK } from '#cli/config/repository/setup.ts';
import { planChecks, buildCheckState } from '#cli/engine/plan/checks.ts';
import type { Explanation, PathExplanation } from '#cli/types/commands.ts';
import { getCheckInput, listCheckedFiles, buildCheckedFileMatcher } from '#cli/engine/plan/files.ts';

import {
    CHECKS_HEADING,
    IGNORES_HEADING,
    UNCHECKED_CAUSE,
    COVERING_IGNORES,
    MARK_GENERATED_MESSAGE,
    BINARY_ELIGIBLE_MESSAGE,
    MISSING_SETTINGS_MESSAGE,
    VENDORED_ELIGIBLE_MESSAGE,
    GENERATED_ELIGIBLE_MESSAGE,
} from '#cli/config/commands/lookup.ts';

function formatUncheckedKind(file: TrackedFile): string | null {
    if (file.kind === 'binary') return BINARY_ELIGIBLE_MESSAGE;
    if (file.kind === 'generated') return GENERATED_ELIGIBLE_MESSAGE;
    return file.kind === 'vendored' ? VENDORED_ELIGIBLE_MESSAGE : null;
}

/**
Name the gspot unignore command of each ignore that keeps a check from reading the file, with its paths written from
the current folder.
*/
function formatRemedy(session: Session, file: TrackedFile, levelOnChecks: PlannedCheck[], cwd: string): string {
    const readers = new Set(
        levelOnChecks.filter((planned) => buildCheckedFileMatcher(planned)(file)).map(({ check }) => check.id),
    );
    const undos = session.settings.ignore
        .filter(
            (ignore) =>
                ignore.paths !== undefined &&
                ignore.rule === undefined &&
                file.path !== '' &&
                buildIgnoreMatcher(ignore.paths)(file.path) &&
                (ignore.check === undefined || readers.has(ignore.check)),
        )
        .map((ignore) => formatIgnoreCommand('unignore', ignore, { root: session.root, cwd }));
    if (undos.length === 0) return MARK_GENERATED_MESSAGE;
    const [one, many] = COVERING_IGNORES;
    const ignores = undos.length === 1 ? one : many;
    const undoList = new Intl.ListFormat('en', { type: 'conjunction' }).format(undos);
    return `${ignores} this file. To check it, run ${undoList}.`;
}

function buildPathFacts(session: Session, file: TrackedFile, cwd: string): PathExplanation {
    const { path } = file;
    const scope = selectScope(path, session.scopes);
    const plannedChecks = planChecks(session, { stage: 'any', keepLevelOff: true }).filter(
        ({ check }) => getCheckInput(check) === 'paths',
    );
    const levelOnChecks = plannedChecks.filter(({ skip }) => skip?.cause !== 'level');
    const matchingChecks = plannedChecks.filter((planned) =>
        listCheckedFiles(planned).some((file) => file.path === path),
    );
    const running = levelOnChecks.filter((planned) => matchingChecks.includes(planned));
    const selecting = new Set(
        running.flatMap(({ configuration }) => (configuration === undefined ? [] : [configuration.name])),
    );
    const report: PathExplanation = {
        path,
        scope: scope.path,
        fileKind: file.kind,
        tags: file.tags,
        configurations: scope.configurations.map(({ name }) => name).filter((name) => selecting.has(name)),
        checks: matchingChecks.map((planned) => ({
            check: planned.check.id,
            stage: planned.check.stage,
            runs: planned.check.runs,
            ...buildCheckState(planned),
            ...(planned.configuration !== undefined && { configuration: planned.configuration.name }),
        })),
        ignores: session.settings.ignore
            .filter((ignore) => ignore.paths === undefined || buildIgnoreMatcher(ignore.paths)(path))
            .map((ignore) => ({
                ...(ignore.check !== undefined && { check: ignore.check }),
                ...(ignore.rule !== undefined && { rule: ignore.rule }),
                reason: ignore.reason,
            })),
        fileKindOrigin: file.kindOrigin,
        unchecked: formatUncheckedKind(file),
        remedy: null,
    };
    if (running.length === 0 && file.kind === 'source') {
        report.unchecked = UNCHECKED_CAUSE;
        report.remedy = formatRemedy(session, file, levelOnChecks, cwd);
    }
    return report;
}

function formatPathExplanation(explanation: PathExplanation): string {
    const checks = explanation.checks.map((check) => {
        const status = 'cause' in check ? `${check.status} (${check.cause})` : check.status;
        let scope = '';
        if (check.runs === 'scope') scope = '  starts a check of the whole scope';
        else if (check.runs === 'once') scope = '  starts a repository check';
        return `  ${check.check}  ${check.stage}  ${status}${scope}`;
    });
    const ignores = explanation.ignores.map((ignore) => {
        const rule = ignore.rule === undefined ? '' : ` ${ignore.rule}`;
        const reason = `  ${ignore.reason}`;
        return `  ${ignore.check ?? EVERY_CHECK}${rule}${reason}`;
    });
    const scopeName = explanation.scope === '' ? ROOT_SCOPE_MARK : explanation.scope;
    const lines = [
        `${explanation.path}  (scope ${scopeName}, kind ${explanation.fileKind} by ${explanation.fileKindOrigin})`,
        '',
        ...(explanation.unchecked === null ? [] : [explanation.unchecked]),
        ...(explanation.configurations.length === 0 ? [] : [`Checked by: ${explanation.configurations.join(', ')}`]),
        ...(checks.length === 0 ? [] : [CHECKS_HEADING, ...checks]),
        ...(ignores.length === 0 ? [] : [IGNORES_HEADING, ...ignores]),
        ...(explanation.remedy === null ? [] : ['', `To change this: ${explanation.remedy}`]),
    ];
    return `${lines.join('\n')}\n`;
}

export function buildPathExplanation(
    session: Session | undefined,
    subject: string,
    cwd: string,
): Explanation | undefined {
    const isPath = subject.startsWith('./') || subject.startsWith('../');
    if (session === undefined) {
        if (isPath) throw new GspotError('arguments', MISSING_SETTINGS_MESSAGE);
        return undefined;
    }
    const argumentPath = buildArgumentPath(session.root, cwd, subject);
    const file = session.repository.files.find(({ path }) => path === argumentPath);
    if (file === undefined) {
        if (isPath) throw new GspotError('arguments', `${argumentPath} is not a file in this repository.`);
        return undefined;
    }
    const report = buildPathFacts(session, file, cwd);
    return { kind: 'path', subject: argumentPath, text: formatPathExplanation(report), facts: report };
}
