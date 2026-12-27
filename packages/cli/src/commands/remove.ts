import { isTable } from '#cli/system/tables.ts';
import { GspotError } from '#cli/system/errors.ts';
import { GSPOT_REMOVE } from '#cli/config/manifests.ts';
import type { CommandResult } from '#cli/types/system.ts';
import { findRequirementChain } from '#cli/manifests/select.ts';
import { validateReason } from '#cli/settings/validation/reasons.ts';
import { REMOVED_CONFIGURATIONS } from '#cli/config/settings/validation.ts';
import { listDetectedAdditions } from '#cli/repository/detection/proposals.ts';
import { REMOVED_ACTION, UNSELECTED_STATE } from '#cli/config/commands/edits.ts';
import { removeFromList, removeUnreadSettings } from '#cli/settings/toml/edit.ts';
import type { ScopeFlags, RemoveOptions, CommandDefinition } from '#cli/types/commands.ts';

import {
    SCOPE_OPTION,
    REASON_OPTION,
    REMOVED_SETTINGS_NOTE,
    CONFIGURATIONS_ARGUMENT,
} from '#cli/config/commands/help.ts';
import {
    writeSettingsEdit,
    buildUnchangedResult,
    formatConfigurationChange,
    readConfigurationEditContext,
} from '#cli/commands/edits.ts';

function assertRemovable(names: string[], kept: string[]): void {
    for (const configuration of names) {
        const chain = kept
            .map((name) => findRequirementChain(configuration, name, new Set()))
            .find((found) => found !== undefined);
        if (chain)
            throw new GspotError(
                'arguments',
                `Cannot remove ${configuration}: ${chain.join(' requires ')}. Remove ${chain[0] as string} first, or keep ${configuration}.`,
            );
    }
}

async function runRemoveCommand(options: RemoveOptions): Promise<CommandResult> {
    const context = await readConfigurationEditContext(options);
    using _session = context.session;
    const { file, scopePath, scopeTable, selected: selectedNames } = context;
    const detected = listDetectedAdditions(context.session)
        .filter((addition) => addition.scopePath === scopePath)
        .flatMap((addition) => addition.configurations);
    const selected = [...new Set([...selectedNames, ...detected])];
    const kept = selected.filter((name) => !options.configurations.includes(name));
    assertRemovable(options.configurations, kept);
    if (options.configurations.every((name) => !selected.includes(name))) {
        const names = new Intl.ListFormat('en', { type: 'conjunction' }).format(options.configurations);
        return buildUnchangedResult(
            `No change: ${names} ${options.configurations.length === 1 ? 'is' : 'are'} ${UNSELECTED_STATE}.`,
        );
    }
    const previous = scopeTable[REMOVED_CONFIGURATIONS];
    const removed = options.configurations.filter((name) => selected.includes(name));
    removeFromList(scopeTable, 'configurations', removed);
    scopeTable[REMOVED_CONFIGURATIONS] = {
        ...(isTable(previous) && previous),
        ...Object.fromEntries(removed.map((name) => [name, options.reason])),
    };
    const where = scopePath === '' ? '' : ` from scope ${scopePath}`;
    const unchanged = options.configurations.filter((name) => !selected.includes(name));
    const discarded = removeUnreadSettings(
        file.table,
        scopePath,
        new Set(context.session.scopes.map(({ path }) => path)),
    );
    const summary =
        formatConfigurationChange({
            action: REMOVED_ACTION,
            changed: removed,
            where,
            unchanged,
            state: UNSELECTED_STATE,
        }) + discarded.summary;
    return await writeSettingsEdit(context, {
        summary,
        notes: discarded.removedSettings ? [REMOVED_SETTINGS_NOTE] : [],
    });
}

export const REMOVE_COMMAND: CommandDefinition<
    [string[]],
    ScopeFlags & Pick<RemoveOptions, 'reason'>,
    Omit<RemoveOptions, 'root'>
> = {
    name: 'remove',
    arguments: [{ term: CONFIGURATIONS_ARGUMENT }],
    options: [{ flags: REASON_OPTION, required: true }, { flags: SCOPE_OPTION }],
    checksPin: true,
    parse: ({ arguments: commandArguments, flags: { reason, scope: scopePath }, cwd }) => {
        const [configurations] = commandArguments;
        const invalid = validateReason(`${GSPOT_REMOVE} --reason`, reason);
        if (invalid !== undefined) throw new GspotError('arguments', invalid);
        return { cwd, configurations: [...new Set(configurations)], reason, scopePath };
    },
    run: runRemoveCommand,
};
