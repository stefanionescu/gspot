import { isTable } from '#cli/system/tables.ts';
import { getRequired } from '#cli/system/maps.ts';
import type { TomlTable } from '#cli/types/settings.ts';
import { overlayTable } from '#cli/settings/toml/edit.ts';
import type { CommandResult } from '#cli/types/system.ts';
import { SCOPE_OPTION } from '#cli/config/commands/help.ts';
import { formatNameState } from '#cli/system/text/messages.ts';
import { selectConfigurations } from '#cli/manifests/select.ts';
import { buildDetectedTables } from '#cli/configurations/detected.ts';
import { REMOVED_CONFIGURATIONS } from '#cli/config/settings/validation.ts';
import type { ScopeFlags, CommandDefinition, ConfigurationsOptions } from '#cli/types/commands.ts';

import {
    writeSettingsEdit,
    buildUnchangedResult,
    formatConfigurationChange,
    readConfigurationEditContext,
} from '#cli/commands/edits.ts';

function restoreConfigurations(table: TomlTable, added: string[]): void {
    const previous = table[REMOVED_CONFIGURATIONS];
    if (!isTable(previous)) return;
    const remaining = Object.entries(previous).filter(([name]) => !added.includes(name));
    if (remaining.length === 0) Reflect.deleteProperty(table, REMOVED_CONFIGURATIONS);
    else table[REMOVED_CONFIGURATIONS] = Object.fromEntries(remaining);
}

async function runAddCommand(options: ConfigurationsOptions): Promise<CommandResult> {
    const context = await readConfigurationEditContext(options, options.configurations);
    const { scopePath, scopeTable, scopeSettings, selected } = context;
    if (options.configurations.every((name) => selected.includes(name))) {
        return buildUnchangedResult(`No change: ${formatNameState(options.configurations, 'already selected')}.`);
    }
    const scopeConfigurations = scopeSettings.configurations;
    const list = [...scopeConfigurations];
    const added = options.configurations.filter((name) => !selected.includes(name));
    list.push(...added.filter((name) => !list.includes(name)));
    scopeTable['configurations'] = list;
    restoreConfigurations(scopeTable, options.configurations);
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
        action: 'Added',
        changed: added,
        where,
        unchanged,
        state: 'already selected',
    });
    return await writeSettingsEdit(context, { summary });
}

export const ADD_COMMAND: CommandDefinition<[string[]], ScopeFlags, Omit<ConfigurationsOptions, 'root'>> = {
    name: 'add',
    arguments: [{ term: '<configuration...>' }],
    options: [{ flags: SCOPE_OPTION }],
    checksPin: true,
    parse: ({ arguments: commandArguments, flags: { scope: scopePath }, cwd }) => {
        const [configurations] = commandArguments;
        return { cwd, configurations: [...new Set(configurations)], scopePath };
    },
    run: runAddCommand,
};
