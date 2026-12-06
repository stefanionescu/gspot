import { realpathSync } from 'node:fs';
import { EXIT_FINDINGS } from '#cli/config/system.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { parseSettings } from '#cli/settings/parse.ts';
import { GSPOT_INSTALL } from '#cli/config/manifests.ts';
import { readSettingsText } from '#cli/settings/toml/file.ts';
import { listHostCheckTools } from '#cli/engine/plan/tools.ts';
import { installTools } from '#cli/tools/installers/install.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import type { RunCache, CommandResult } from '#cli/types/system.ts';
import { CHANGE_LABEL_WIDTH } from '#cli/config/generation/files.ts';
import { listGeneratedChangeLines } from '#cli/generation/report.ts';
import { openSession, listVerifiedFiles } from '#cli/engine/session.ts';
import { runCancelableCommand } from '#cli/system/processes/signals.ts';
import type { CommandDefinition, InstallCommandJson } from '#cli/types/commands.ts';

import {
    FILES_CHANGED_MESSAGE,
    TOOLS_CHANGED_MESSAGE,
    TOOLS_MISSING_MESSAGE,
    TOOLS_INSTALLED_MESSAGE,
    INSTALLATION_STOPPED_MESSAGE,
} from '#cli/config/commands/setup.ts';

async function runInstallCommand(root: string, cancelSignal: AbortSignal): Promise<CommandResult<InstallCommandJson>> {
    const cache: RunCache = { root: realpathSync(root), sources: new Map(), texts: new WeakMap(), values: new Map() };
    const settings = parseSettings(readSettingsText(root).text, root);
    const listing = await listVerifiedFiles(cache, { settings, cancelSignal }, GSPOT_INSTALL);
    const session = await openSession(root, { cancelSignal, cache, settings, listing });
    const writer = openFiles(root);
    const report = await writeEveryGeneratedFile(session, writer);
    const { installed, missing, notes, steps } = await installTools(session, {
        checkTools: listHostCheckTools(session),
        rerun: GSPOT_INSTALL,
    });
    const changes = listGeneratedChangeLines(report);
    let summary = TOOLS_INSTALLED_MESSAGE;
    if (missing.length > 0) summary = TOOLS_MISSING_MESSAGE;
    else if (installed.length > 0) summary = TOOLS_CHANGED_MESSAGE;
    else if (changes.length > 0) summary = FILES_CHANGED_MESSAGE;
    const allNotes = [...report.notes, ...notes];
    const noteLines = allNotes.map((note) => `${'note'.padEnd(CHANGE_LABEL_WIDTH)}${note}`);
    return {
        text: `${[...changes, ...(installed.length === 0 ? [summary] : installed), ...noteLines, ...missing].join('\n')}\n`,
        json: { ...report, summary, installed, steps, notes: allNotes, missing },
        exitCode: missing.length === 0 ? 0 : EXIT_FINDINGS,
    };
}

export const INSTALL_COMMAND: CommandDefinition = {
    name: 'install',
    checksPin: true,
    run: async ({ root }) =>
        await runCancelableCommand(
            (cancelSignal) => runInstallCommand(root, cancelSignal),
            INSTALLATION_STOPPED_MESSAGE,
        ),
};
