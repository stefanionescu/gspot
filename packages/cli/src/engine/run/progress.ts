import { MILLISECONDS_PER_SECOND } from '#cli/config/system.ts';
import type { CheckResult, CheckProgress } from '#cli/types/engine.ts';
import { writeProgress, rewriteProgress } from '#cli/system/terminal.ts';

import {
    STAGED_FILES,
    WORKING_TREE,
    SHORT_HASH_LENGTH,
    RUNNING_CHECKS_SHOWN,
    PROGRESS_INTERVAL_MILLISECONDS,
} from '#cli/config/engine.ts';

function formatRunningChecks(running: Array<Pick<CheckResult, 'check' | 'scope'>>): string {
    const names = running.slice(0, RUNNING_CHECKS_SHOWN).map(({ check, scope }) => {
        const scopePrefix = scope === '' ? '' : `${scope}  `;
        return `${scopePrefix}${check}`;
    });
    const hidden = running.length - names.length;
    return new Intl.ListFormat('en', { type: 'conjunction' }).format(
        hidden > 0 ? [...names, `${String(hidden)} more`] : names,
    );
}

export function formatCheckedContent(comparison: CheckProgress['comparison']): string {
    if (comparison?.content === 'index') return STAGED_FILES;
    return comparison?.content === 'commit'
        ? `commit ${comparison.reference.slice(0, SHORT_HASH_LENGTH)}`
        : WORKING_TREE;
}

/**
Rewrite the progress line when stderr takes one. Otherwise print a line only for the checks that run past the progress
interval: the checks still running at each interval, and a check that finishes after it.
*/
export function printProgress(progress: CheckProgress): void {
    const subject = formatCheckedContent(progress.comparison);
    if (rewriteProgress(`Checking ${subject}: ${String(progress.finished)} of ${String(progress.total)} checks done`))
        return;
    if (progress.kind === 'running') {
        if (progress.running.length > 0) {
            const elapsedSeconds = `${(progress.elapsed / MILLISECONDS_PER_SECOND).toFixed(1)}s`;
            writeProgress(`running  ${formatRunningChecks(progress.running)}  ${elapsedSeconds}\n`);
        }
        return;
    }
    if (progress.duration < PROGRESS_INTERVAL_MILLISECONDS) return;
    const scopePrefix = progress.scope === '' ? '' : `${progress.scope}  `;
    const seconds = `${(progress.duration / MILLISECONDS_PER_SECOND).toFixed(1)}s`;
    writeProgress(`done  ${scopePrefix}${progress.check}  ${seconds}\n`);
}
