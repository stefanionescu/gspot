import { listCheckedFiles } from '#cli/engine/plan/files.ts';
import type { ScriptFile } from '#cli/types/configurations/language.ts';
import { BASH_SOURCE_COMMANDS } from '#cli/config/configurations/shared.ts';
import { readScripts } from '#cli/configurations/language/bash/checks/scripts.ts';
import type { CheckCode, CheckFinding, CheckSession, PlannedCheck } from '#cli/types/engine.ts';
import { ZSH_TAG, READS_NO_POSITIONAL, UNREAD_ARGUMENTS_RULE } from '#cli/config/configurations/bash/scripts.ts';

function listFunctionCalls(scripts: ScriptFile[], target: ScriptFile, name: string): ScriptFile['calls'] {
    const callers = scripts.filter(
        (file) => file === target || file.commands.some((call) => BASH_SOURCE_COMMANDS.has(call.name)),
    );
    return callers.flatMap((file) => file.calls.filter((call) => call.name === name));
}

function formatUnreadPositions(width: number, highest: number): string {
    const unread = Array.from({ length: width - highest }, (_, offset) => String(highest + offset + 1));
    const unreadList = new Intl.ListFormat('en', { type: 'conjunction' }).format(unread);
    const unreadState = `${unreadList} ${unread.length === 1 ? 'is' : 'are'} never read`;
    return `${unread.length === 1 ? 'position' : 'positions'} ${unreadState}`;
}

function isChanged(
    name: string,
    file: ScriptFile,
    { scripts, narrowed }: { scripts: ScriptFile[]; narrowed: string[] | undefined },
): boolean {
    const callers = scripts.filter(({ calls }) => calls.some((call) => call.name === name));
    return narrowed === undefined || [file, ...callers].some(({ path }) => narrowed.includes(path));
}

async function checkUnreadArguments(session: CheckSession, planned: PlannedCheck): Promise<CheckFinding[]> {
    const scripts = await readScripts(session, { ...planned, files: listCheckedFiles(planned) });
    const narrowed = session.selection?.paths;
    // A zsh function can read its arguments through $argv, which this check does not count. The calls in zsh files
    // still count.
    const zsh = new Set(planned.files.filter((file) => file.tags.includes(ZSH_TAG)).map((file) => file.path));
    return scripts.flatMap((file) =>
        file.functions.flatMap((scriptFunction) => {
            if (zsh.has(file.path) || !isChanged(scriptFunction.name, file, { scripts, narrowed })) return [];
            const width = Math.max(
                0,
                ...listFunctionCalls(scripts, file, scriptFunction.name)
                    .filter((call) => !call.forwards)
                    .map((call) => call.count),
            );
            const highest = scriptFunction.highestRead;
            if (width <= highest) return [];
            const read = highest === 0 ? READS_NO_POSITIONAL : `reads none past $${String(highest)}`;
            const positions = formatUnreadPositions(width, highest);
            const argumentCount = `${String(width)} argument${width === 1 ? '' : 's'}`;
            return [
                {
                    file: file.path,
                    line: scriptFunction.start,
                    rule: UNREAD_ARGUMENTS_RULE,
                    message: `${scriptFunction.name} is called with up to ${argumentCount} but ${read}: ${positions}.`,
                },
            ];
        }),
    );
}

export const BASH_UNREAD_ARGUMENTS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'bash/unread-arguments': { check: checkUnreadArguments },
};
