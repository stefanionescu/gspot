import { statSync } from 'node:fs';
import { sep, join } from 'node:path';
import { GspotError } from '#cli/system/errors.ts';
import type { Session } from '#cli/types/tools.ts';
import type { Scope } from '#cli/types/settings.ts';
import type { RunCache } from '#cli/types/system.ts';
import { readUnlessMissing } from '#cli/system/paths.ts';
import { findSetting } from '#cli/settings/values/inherit.ts';
import { PACKAGE_JSON } from '#cli/config/parsers/projects.ts';
import { limitProcess } from '#cli/engine/run/tool-runs/pool.ts';
import { ROOT_SCOPE_MARK } from '#cli/config/repository/setup.ts';
import { listConfigurationsOffering } from '#cli/settings/available.ts';
import { formatUnknownSetting } from '#cli/settings/validation/keys.ts';
import { addPluginExtensions } from '#cli/repository/files/selection.ts';
import { listWorkspaceMembers } from '#cli/repository/projects/workspaces.ts';
import { getConfigPath, selectPointerPath } from '#cli/engine/run/tool-runs/configs.ts';
import type { CommandLine, CheckSession, PlannedCheck, Substitutions, CommandArgument } from '#cli/types/engine.ts';

import {
    EACH_PLACEHOLDER,
    FILE_PLACEHOLDER,
    FORMATTER_CHECKS,
    FILES_PLACEHOLDER,
    COMMAND_PLACEHOLDER,
    WORKSPACE_PLACEHOLDER,
    SETTING_ONLY_PLACEHOLDER,
    PROCESS_PLACEHOLDER_LIMIT,
} from '#cli/config/engine.ts';

function assertArgumentList(value: unknown, name: string): string[] {
    if (Array.isArray(value) && value.every((element) => typeof element === 'string')) return value;
    throw new GspotError('settings', `Command setting ${name} must contain only string arguments.`);
}

/**
Get the value that a scope holds for the setting a placeholder names. An optional setting that no table sets has no
value. A name that the scope has no setting for is refused. When another scope has the setting, the note names that
scope and the configurations it selects that offer the setting. Otherwise the note adds the text of
formatUnknownSetting, which names a misspelled setting, the settings of a table, or a configuration to add.
*/
function getScopeSetting(session: Pick<Session, 'scopes'>, scope: Scope, name: string): unknown {
    const { valuesByKey } = scope.settings;
    if (Object.hasOwn(valuesByKey, name)) return valuesByKey[name];
    const place = scope.path === '' ? ROOT_SCOPE_MARK : scope.path;
    const owner = session.scopes.find((scope) => Object.hasOwn(scope.settings.valuesByKey, name));
    if (owner === undefined) {
        const offered = new Set(session.scopes.flatMap((scope) => scope.availableSettings.settings.keys().toArray()));
        const available = scope.availableSettings.settings.keys().toArray();
        throw new GspotError(
            'settings',
            `A placeholder in scope ${place} cannot be filled. ${formatUnknownSetting(name, { available, offered })}`,
        );
    }
    const offering = listConfigurationsOffering(findSetting(owner.availableSettings, name)?.setting.name ?? name);
    const missing = new Intl.ListFormat('en', { type: 'conjunction' }).format(
        owner.settings.configurations.filter(
            (each) => !scope.settings.configurations.includes(each) && offering.includes(each),
        ),
    );
    throw new GspotError(
        'settings',
        `A placeholder in scope ${place} names ${name}. Scope ${owner.path === '' ? ROOT_SCOPE_MARK : owner.path} has it, because it selects ${missing}. Select ${missing} in scope ${place} too, or write the value into the command.`,
    );
}

function expandEachPlaceholder(session: CheckSession, planned: PlannedCheck, argument: string): string[] | undefined {
    const groups = EACH_PLACEHOLDER.exec(argument)?.groups;
    const flag = groups?.['flag'];
    const name = groups?.['setting'];
    if (flag === undefined || name === undefined) return undefined;
    return assertArgumentList(getScopeSetting(session, planned.scope, name) ?? [], name).flatMap((value) => [
        flag,
        value.split('/').join(sep),
    ]);
}

function expandArgument(
    session: CheckSession,
    planned: PlannedCheck,
    argument: string,
    substitutions: Substitutions,
): CommandArgument[] {
    const files = FILES_PLACEHOLDER.exec(argument);
    if (files !== null) return substitutions.files.map((file) => `${files.groups?.['prefix'] ?? ''}${file}`);
    if (argument === FILE_PLACEHOLDER) return [{ file: true }];
    const workspace = WORKSPACE_PLACEHOLDER.exec(argument)?.[1];
    if (workspace !== undefined)
        return substitutions.scopePath !== '' &&
            listWorkspaceMembers(session.cache, '').includes(substitutions.scopePath)
            ? [workspace, substitutions.scopePath]
            : [];
    return [replacePlaceholders(session, planned, argument, substitutions)];
}

function buildFormattedExtensions({ scope: { configurations } }: PlannedCheck): string {
    const extensions = configurations.flatMap((configuration) =>
        configuration.checks
            .filter(({ id }) => FORMATTER_CHECKS.has(id))
            .flatMap((check) => addPluginExtensions(check.files ?? configuration.files, configurations).extensions),
    );
    return String.raw`\.(${[...new Set(extensions)].map((extension) => extension.slice(1)).join('|')})$`;
}

function buildPlaceholderValues(
    session: CheckSession,
    planned: PlannedCheck,
    substitutions: Substitutions,
): Record<string, (value: string) => string> {
    return {
        setting: (name) => getScalarSetting(session, planned.scope, name),
        config_file: (name) =>
            join(substitutions.root, getConfigPath(session, planned, name))
                .split('/')
                .join(sep),
        pointer: (name) => selectPointerPath(session, substitutions.scopePath, name).split('/').join(sep),
        formatted_extensions: () => buildFormattedExtensions(planned),
        scope: () => (substitutions.scopePath === '' ? ROOT_SCOPE_MARK : substitutions.scopePath),
        root: () => substitutions.root,
        message_file: () => substitutions.messageFile ?? '',
        // A tool that starts its own workers takes one slot of the pool. It gets one worker per slot of the pool, but no
        // more workers than the files of its command line, and no more than the limit, because each worker holds the
        // memory of a whole tool. The batches measure a command without its files, and a command without files gets
        // its widest value.
        processes: () => {
            const { concurrency } = limitProcess;
            const files = substitutions.files.length;
            return String(Math.min(concurrency, PROCESS_PLACEHOLDER_LIMIT, files === 0 ? concurrency : files));
        },
    };
}

/**
Check whether a check that names {workspace:<flag>} runs in its scope folder. That happens when the scope holds its own
package.json and no workspace declares it. The tool then runs in that package as in a repository of its own, and
reports its paths from there.
*/
export function isPackageFolderRun(cache: RunCache, planned: PlannedCheck): boolean {
    const scopePath = planned.scope.path;
    if (scopePath === '' || (planned.check.command ?? []).every((argument) => !WORKSPACE_PLACEHOLDER.test(argument)))
        return false;
    return (
        readUnlessMissing(() => statSync(join(cache.root, scopePath, PACKAGE_JSON))) !== undefined &&
        !listWorkspaceMembers(cache, '').includes(scopePath)
    );
}

export function getScalarSetting(session: Pick<Session, 'scopes'>, scope: Scope, name: string): string {
    const found = getScopeSetting(session, scope, name);
    if (Array.isArray(found))
        throw new GspotError('settings', `List setting ${name} must occupy a whole command argument.`);
    return typeof found === 'string' || typeof found === 'number' || typeof found === 'boolean' ? String(found) : '';
}

/**
Expands a scalar command argument or environment value from the check scope. One pass reads the whole text, so a value
that a setting supplies stays literal.
*/
export function replacePlaceholders(
    session: CheckSession,
    planned: PlannedCheck,
    argument: string,
    substitutions: Substitutions,
): string {
    const values = buildPlaceholderValues(session, planned, substitutions);
    return argument.replaceAll(
        COMMAND_PLACEHOLDER,
        (placeholder, name: string, value: string = '') => values[name]?.(value) ?? placeholder,
    );
}

export function expandCommand(
    session: CheckSession,
    planned: PlannedCheck,
    command: string[],
    substitutions: Substitutions,
): CommandArgument[] {
    return command.flatMap((argument) => {
        const name = SETTING_ONLY_PLACEHOLDER.exec(argument)?.groups?.['name'];
        if (name !== undefined) {
            const value = getScopeSetting(session, planned.scope, name);
            if (Array.isArray(value)) return assertArgumentList(value, name);
        }

        const replaced = expandEachPlaceholder(session, planned, argument);
        return replaced ?? expandArgument(session, planned, argument, substitutions);
    });
}

export function buildFileCommandLines(command: CommandArgument[], files: string[]): CommandLine[] {
    const hasFile = command.some((segment) => typeof segment !== 'string');
    return (hasFile ? files : ['']).map((file) => ({
        commandArguments: command.map((argument) => (typeof argument === 'string' ? argument : file)),
        ...(hasFile && { file }),
    }));
}
