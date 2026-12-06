import { listToolNames } from '#cli/manifests/tools.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { SETTINGS_FILE } from '#cli/config/repository/files.ts';
import { listReplacedTools } from '#cli/tools/replaced-tools.ts';
import { LINT_COMMAND_NAMES } from '#cli/config/repository/setup.ts';
import { listGeneratedPaths } from '#cli/repository/files/classify.ts';
import { listConflictingConfigs } from '#cli/repository/setup/conflicts.ts';
import { decodeCachedText, readOptionalBytes } from '#cli/system/files/reads.ts';
import { findLine, listLintCommands } from '#cli/repository/setup/lint-commands.ts';
import type { CheckCode, CheckFinding, CheckSession, PlannedCheck } from '#cli/types/engine.ts';
import { GSPOT_RULES, CONFLICTING_CONFIG_EXPLANATIONS } from '#cli/config/configurations/gspot.ts';

function checkConflictingConfigs(session: CheckSession, _planned: PlannedCheck): CheckFinding[] {
    const tools = listToolNames(session.toolConfigurations);
    const generated = listGeneratedPaths(session.repository.files);
    const conflicts = listConflictingConfigs(session.root, session.repository.files, readConfigurations().values())
        .filter(({ tool, path, pointer }) => tools.has(tool) && !generated.has(path) && pointer !== true)
        .map(({ tool, path, shared, table, key }) => {
            let line = 1;
            if (table !== undefined) {
                const configBytes = readOptionalBytes(session.cache, path, path);
                const configText = configBytes === undefined ? '' : decodeCachedText(session.cache, configBytes, path);
                line = findLine(configText, `[${table}`);
            }
            return {
                file: path,
                line,
                rule: GSPOT_RULES.conflictingConfig,
                message: shared
                    ? `gspot writes the settings for ${tool}, so ${table ?? key ?? tool} in ${path} no longer applies. Delete the section, and move any rule you need into gspot.toml.`
                    : `gspot writes the settings for ${tool}, so ${path} no longer applies. Delete it, and move any rule you need into gspot.toml.`,
            };
        });
    const commands = listLintCommands({
        root: session.root,
        files: session.repository.files,
        ...listReplacedTools(session.toolConfigurations),
    }).map(({ file, line, source, command, tool, fix }) => {
        const shown = source === 'dependency' ? command : `\`${command}\``;
        return {
            file,
            line,
            rule: GSPOT_RULES.lintCommand,
            message: `${LINT_COMMAND_NAMES[source]} ${source === 'settings' ? 'configures' : 'calls'} ${tool}: ${shown}. ${fix}`,
        };
    });
    const findings = [...conflicts, ...commands];
    const narrowed = session.selection?.paths;
    return narrowed === undefined || narrowed.includes(SETTINGS_FILE)
        ? findings
        : findings.filter(({ file }) => narrowed.includes(file));
}

export const GSPOT_CONFLICTING_CONFIGS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'gspot/conflicting-configs': { check: checkConflictingConfigs, explanations: CONFLICTING_CONFIG_EXPLANATIONS },
};
