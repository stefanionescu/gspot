import { GspotError } from '#cli/system/errors.ts';
import { PATH_PLACEHOLDER } from '#cli/config/engine.ts';
import type { CommandResult } from '#cli/types/system.ts';
import type { IgnoreRecord } from '#cli/types/settings.ts';
import { assertCheckExists } from '#cli/manifests/checks.ts';
import { buildArgumentPaths } from '#cli/settings/values/paths.ts';
import { NO_CHECK_RULE_MESSAGE } from '#cli/config/settings/file.ts';
import { removeIgnores, formatIgnoreCommand } from '#cli/settings/ignores.ts';
import { CHECK_PLACEHOLDER, NO_CHECK_IGNORE_TEXTS } from '#cli/config/commands/edits.ts';
import { RULE_OPTION, PATHS_OPTION, CHECK_ARGUMENT } from '#cli/config/commands/help.ts';
import { readEditContext, writeSettingsEdit, buildUnchangedResult } from '#cli/commands/edits.ts';
import type { IgnoreFlags, IgnoreTarget, IgnoreOptions, CommandDefinition } from '#cli/types/commands.ts';

function formatIgnoreTarget(options: Pick<IgnoreOptions, 'check' | 'rule' | 'paths'>): IgnoreTarget {
    if (options.check === undefined) return NO_CHECK_IGNORE_TEXTS;
    const subject = options.rule === undefined ? options.check : `rule ${options.rule} of ${options.check}`;
    const paths =
        options.paths === undefined
            ? ''
            : ` for ${new Intl.ListFormat('en', { type: 'conjunction' }).format(options.paths)}`;
    return { unmatched: `${subject} has no matching ignore`, removed: `of ${subject}${paths}` };
}

function listEverywhereNotes(check: string | undefined, everywhere: IgnoreRecord[]): string[] {
    if (check === undefined) return [];
    return [...new Set(everywhere.map(({ rule }) => rule))].map((rule) => {
        const command = formatIgnoreCommand('unignore', { check, rule });
        const subject = rule === undefined ? check : `rule ${rule} of ${check}`;
        return `The ignore of ${subject} covers every path, so --paths removes nothing from it. Run ${command} to remove it.`;
    });
}

async function runUnignoreCommand(options: Omit<IgnoreOptions, 'reason'>): Promise<CommandResult> {
    const paths = buildArgumentPaths(options.root, options.cwd, options.paths, { stored: true });
    const context = await readEditContext(options.root);
    const { file, settings } = context;
    if (options.check !== undefined) assertCheckExists(options.check, settings.commandChecks);
    const { deleted, changedIgnores, removedPaths, everywhere } = removeIgnores(file.table, { ...options, paths });
    const notes = listEverywhereNotes(options.check, everywhere);
    const target = formatIgnoreTarget(options);
    if (deleted + changedIgnores === 0)
        return buildUnchangedResult(
            notes.length === 0 ? `No change: ${target.unmatched}.` : `No change. ${notes.join(' ')}`,
        );
    const removedPathCount = `${String(removedPaths)} path${removedPaths === 1 ? '' : 's'}`;
    const changedIgnoreCount = `${String(changedIgnores)} ignore${changedIgnores === 1 ? '' : 's'}`;
    const summary = [
        {
            count: deleted,
            message: `Removed ${String(deleted)} ignore${deleted === 1 ? '' : 's'} ${target.removed}.`,
        },
        {
            count: changedIgnores,
            message: `Removed ${removedPathCount} from ${changedIgnoreCount} ${target.removed}.`,
        },
    ]
        .filter(({ count }) => count !== 0)
        .map(({ message }) => message)
        .join(' ');
    return await writeSettingsEdit(context, { summary, notes });
}

export const UNIGNORE_COMMAND: CommandDefinition<
    [string | undefined],
    Partial<IgnoreFlags>,
    Omit<IgnoreOptions, 'root' | 'reason'>
> = {
    name: 'unignore',
    arguments: [{ term: CHECK_ARGUMENT }],
    options: [{ flags: RULE_OPTION }, { flags: PATHS_OPTION, repeats: true }],
    checksPin: true,
    parse: ({ arguments: commandArguments, flags: { rule, paths }, cwd }) => {
        const [check] = commandArguments;
        if (check === undefined && rule !== undefined)
            throw new GspotError('arguments', `--rule: ${NO_CHECK_RULE_MESSAGE}`);
        if (check === undefined && paths === undefined)
            throw new GspotError(
                'arguments',
                `Name what to remove: run ${formatIgnoreCommand('unignore', { check: CHECK_PLACEHOLDER })}, or ${formatIgnoreCommand('unignore', { paths: [PATH_PLACEHOLDER] })}.`,
            );
        return { cwd, check, rule, paths };
    },
    run: runUnignoreCommand,
};
