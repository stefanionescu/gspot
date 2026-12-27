import { getRequired } from '#cli/system/tables.ts';
import type { CommandResult } from '#cli/types/system.ts';
import { selectConfigurations } from '#cli/manifests/select.ts';
import { buildDetectedTables } from '#cli/generation/setup/settings.ts';
import { overlayTable, removeTableKeys } from '#cli/settings/toml/edit.ts';
import { REMOVED_CONFIGURATIONS } from '#cli/config/settings/validation.ts';
import { ADDED_ACTION, SELECTED_STATE } from '#cli/config/commands/edits.ts';
import { SCOPE_OPTION, CONFIGURATIONS_ARGUMENT } from '#cli/config/commands/help.ts';
import type { ScopeFlags, CommandDefinition, ConfigurationsOptions } from '#cli/types/commands.ts';

import {
    writeSettingsEdit,
    buildUnchangedResult,
    formatConfigurationChange,
    readConfigurationEditContext,
} from '#cli/commands/edits.ts';

async function runAddCommand(options: ConfigurationsOptions): Promise<CommandResult> {
    const context = await readConfigurationEditContext(options, options.configurations);
    using _session = context.session;
    const { scopePath, scopeTable, scopeSettings, selected } = context;
    if (options.configurations.every((name) => selected.includes(name))) {
        const names = new Intl.ListFormat('en', { type: 'conjunction' }).format(options.configurations);
        return buildUnchangedResult(
            `No change: ${names} ${options.configurations.length === 1 ? 'is' : 'are'} ${SELECTED_STATE}.`,
        );
    }
    const scopeConfigurations = scopeSettings.configurations;
    const list = [...scopeConfigurations];
    const added = options.configurations.filter((name) => !selected.includes(name));
    list.push(...added.filter((name) => !list.includes(name)));
    scopeTable['configurations'] = list;
    removeTableKeys(scopeTable, REMOVED_CONFIGURATIONS, options.configurations);
    const { repository } = context.session;
    const newlySelected = selectConfigurations(added).filter(({ name }) => !selected.includes(name));
    const detected = buildDetectedTables([{ scopePath, configurations: newlySelected }], {
        repository,
        scopes: repository.scopeFolders,
    });
    overlayTable(scopeTable, getRequired(detected, scopePath, 'detected table'));
    const where = scopePath === '' ? '' : ` to scope ${scopePath}`;
    const unchanged = options.configurations.filter((name) => selected.includes(name));
    const summary = formatConfigurationChange({
        action: ADDED_ACTION,
        changed: added,
        where,
        unchanged,
        state: SELECTED_STATE,
    });
    return await writeSettingsEdit(context, { summary });
}

export const ADD_COMMAND: CommandDefinition<[string[]], ScopeFlags, Omit<ConfigurationsOptions, 'root'>> = {
    name: 'add',
    arguments: [{ term: CONFIGURATIONS_ARGUMENT }],
    options: [{ flags: SCOPE_OPTION }],
    checksPin: true,
    parse: ({ arguments: commandArguments, flags: { scope: scopePath }, cwd }) => {
        const [configurations] = commandArguments;
        return { cwd, configurations: [...new Set(configurations)], scopePath };
    },
    run: runAddCommand,
};
