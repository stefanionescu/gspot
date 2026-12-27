import { GspotError } from '#cli/system/errors.ts';
import type { Session } from '#cli/types/tools.ts';
import { openSession } from '#cli/engine/session.ts';
import type { CommandResult } from '#cli/types/system.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { SETTINGS_FILE } from '#cli/config/repository/files.ts';
import { shipped, listChecksById } from '#cli/manifests/checks.ts';
import { readRuleExplanation } from '#cli/commands/explain/rule.ts';
import { buildPathExplanation } from '#cli/commands/explain/path.ts';
import { buildCheckExplanation } from '#cli/commands/explain/check.ts';
import { listConfigurationsOffering } from '#cli/settings/available.ts';
import { formatUnknownSetting } from '#cli/settings/validation/keys.ts';
import { listInheritedSettings } from '#cli/settings/values/inherit.ts';
import { buildSettingExplanation } from '#cli/commands/explain/setting.ts';
import { RULE_ARGUMENT, SUBJECT_ARGUMENT } from '#cli/config/commands/help.ts';
import { decodeCachedText, readOptionalBytes } from '#cli/system/files/reads.ts';
import { formatCodeList, selectSimilarNames } from '#cli/system/text/messages.ts';
import { buildConfigurationExplanation } from '#cli/commands/explain/configuration.ts';
import type { Explanation, ExplainOptions, CommandDefinition } from '#cli/types/commands.ts';

function formatUnknownSubject(session: Session | undefined, subject: string): string {
    if (listConfigurationsOffering(subject).length > 0)
        return formatUnknownSetting(subject, { available: [], offered: new Set() });
    shipped.checks ??= listChecksById(readConfigurations().values());
    const subjects = [
        ...shipped.checks.keys(),
        ...(session?.settings.commandChecks === undefined ? [] : Object.keys(session.settings.commandChecks)),
        ...readConfigurations().keys(),
        ...(session?.scopes.flatMap((scope) =>
            listInheritedSettings(scope.availableSettings, session.settings, scope.path).map((setting) => setting.key),
        ) ?? []),
    ];
    const near = selectSimilarNames(subject, [...new Set(subjects)]);
    const similar = near.length === 0 ? '' : ` Did you mean ${formatCodeList(near)}?`;
    return `There is no check, lint rule, configuration, setting, or file called ${subject}. Give a check (python/ruff), a lint rule (python/ruff E501), a configuration (python), a setting (limits.max_file_lines), or a file (./src/app.ts).${similar}`;
}

async function runExplainCommand(input: ExplainOptions): Promise<CommandResult> {
    const { subject, rule, verbose, cwd, root } = input;

    const bytes = readOptionalBytes(root, SETTINGS_FILE, SETTINGS_FILE);
    const text = bytes === undefined ? undefined : decodeCachedText(root, bytes, SETTINGS_FILE);
    using session = text === undefined ? undefined : await openSession(root, { offline: true });

    const result =
        rule === undefined
            ? buildSubjectExplanation(session, { subject, cwd })
            : await readRuleExplanation(root, subject, rule, {
                  verbose,
                  ...(session !== undefined && { session }),
              });
    return {
        text: result.text,
        json: { ...result.facts, kind: result.kind, subject: result.subject },
        exitCode: 0,
    };
}

function buildSubjectExplanation(
    session: Session | undefined,
    { subject, cwd }: Pick<ExplainOptions, 'subject' | 'cwd'>,
): Explanation {
    const file = buildPathExplanation(session, subject, cwd);
    if (file !== undefined && subject.startsWith('.')) return file;
    const explanation =
        buildCheckExplanation(session, subject, cwd) ??
        buildSettingExplanation(session, subject) ??
        buildConfigurationExplanation(session, subject) ??
        file;
    if (explanation !== undefined) return explanation;
    throw new GspotError('arguments', formatUnknownSubject(session, subject));
}

export const EXPLAIN_COMMAND: CommandDefinition<
    [string, string | undefined],
    { verbose?: true },
    Omit<ExplainOptions, 'root'>
> = {
    name: 'explain',
    arguments: [{ term: SUBJECT_ARGUMENT }, { term: RULE_ARGUMENT }],
    parse: ({ arguments: commandArguments, flags: { verbose }, cwd }) => {
        const [subject, rule] = commandArguments;
        return { subject, rule, verbose: verbose === true, cwd };
    },
    run: runExplainCommand,
};
