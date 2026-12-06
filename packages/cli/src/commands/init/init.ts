import { print } from '#cli/system/terminal.ts';
import { GspotError } from '#cli/system/errors.ts';
import { openSession } from '#cli/engine/session.ts';
import { EXIT_FINDINGS } from '#cli/config/system.ts';
import type { ToolFolders } from '#cli/types/tools.ts';
import { formatDetection } from '#cli/commands/init/report.ts';
import { listHostCheckTools } from '#cli/engine/plan/tools.ts';
import { SETTINGS_FILE } from '#cli/config/repository/files.ts';
import { installTools } from '#cli/tools/installers/install.ts';
import { formatInitPlan } from '#cli/generation/setup/report.ts';
import { readTemplate } from '#cli/generation/setup/template.ts';
import { CHANGE_LABEL_WIDTH } from '#cli/config/generation/files.ts';
import { runCancelableCommand } from '#cli/system/processes/signals.ts';
import { assertFilesCommitted } from '#cli/generation/setup/conflicts.ts';
import { planInit, writeInitFiles } from '#cli/generation/setup/planner.ts';
import { LEVELS, GSPOT_INIT, GSPOT_INSTALL } from '#cli/config/manifests.ts';
import type { CommandResult, CanceledCommandJson } from '#cli/types/system.ts';
import { decodeCachedText, readOptionalBytes } from '#cli/system/files/reads.ts';
import type { InitJson, InitFlags, CommandDefinition } from '#cli/types/commands.ts';
import { FROM_OPTION, LEVEL_OPTION, CONFIGURATIONS_OPTION } from '#cli/config/commands/help.ts';
import type { InitOptions, InitPlanning, GeneratedFilesReport } from '#cli/types/generation.ts';

import {
    NEXT_PIN_MESSAGE,
    NEXT_STEPS_MESSAGE,
    WROTE_PLAN_MESSAGE,
    INIT_STOPPED_MESSAGE,
    FROM_CONFLICT_MESSAGE,
    SETTINGS_EXIST_MESSAGE,
    EMPTY_CONFIGURATIONS_MESSAGE,
} from '#cli/config/commands/setup.ts';

async function installInitTools(
    root: string,
    { initPlan, applied }: { initPlan: InitPlanning; applied: GeneratedFilesReport },
    cancelSignal: AbortSignal,
): Promise<CommandResult<InitJson>> {
    const { plan, settingsText, pinPath } = initPlan;
    const session = await openSession(root, { cancelSignal, startRunner: initPlan.session.startRunner });
    // Init has written gspot.toml, so gspot install repeats what failed.
    const installation = await installTools(session, { checkTools: listHostCheckTools(session), rerun: GSPOT_INSTALL });
    const { installed, missing, steps } = installation;
    const notes = [...applied.notes, ...installation.notes];
    const lines = [
        WROTE_PLAN_MESSAGE,
        ...applied.notes.map((note) => `${'note'.padEnd(CHANGE_LABEL_WIDTH)}${note}`),
        ...installed,
        ...installation.notes.map((note) => `${'note'.padEnd(CHANGE_LABEL_WIDTH)}${note}`),
        ...missing,
    ];
    const next =
        pinPath === undefined
            ? NEXT_STEPS_MESSAGE
            : NEXT_PIN_MESSAGE.replace('{runner}', () => session.startRunner.name).replace('{file}', () => pinPath);
    return {
        text: [...lines, '', next].join('\n'),
        json: { root, plan, settingsText, ...applied, installed, missing, steps, notes: [...notes, next] },
        exitCode: missing.length === 0 ? 0 : EXIT_FINDINGS,
    };
}

async function runInitCommand({
    root,
    level,
    template,
    configurations,
}: InitOptions & ToolFolders): Promise<CommandResult<InitJson | CanceledCommandJson>> {
    const bytes = readOptionalBytes(root, SETTINGS_FILE, SETTINGS_FILE);
    if ((bytes === undefined ? undefined : decodeCachedText(root, bytes, SETTINGS_FILE)) !== undefined)
        throw new GspotError('arguments', SETTINGS_EXIST_MESSAGE);
    const initPlan = await planInit(root, { level, template, configurations }, GSPOT_INIT);
    await assertFilesCommitted(root, initPlan.replaced);
    print(formatDetection(initPlan.detection));
    print(formatInitPlan(initPlan.plan, initPlan.settingsText));
    return await runCancelableCommand(
        async (cancelSignal) =>
            installInitTools(root, { initPlan, applied: await writeInitFiles(root, initPlan) }, cancelSignal),
        INIT_STOPPED_MESSAGE,
    );
}

export const INIT_COMMAND: CommandDefinition<[], InitFlags, InitOptions> = {
    name: 'init',
    options: [
        { flags: FROM_OPTION },
        { flags: CONFIGURATIONS_OPTION, list: EMPTY_CONFIGURATIONS_MESSAGE },
        { flags: LEVEL_OPTION, choices: LEVELS },
    ],
    parse: ({ flags: { from, configurations, level }, cwd }) => {
        if (from !== undefined && configurations !== undefined)
            throw new GspotError('arguments', FROM_CONFLICT_MESSAGE);
        return { level, template: from === undefined ? undefined : readTemplate(from, cwd), configurations };
    },
    run: runInitCommand,
};
