import { join } from 'node:path';
import { GspotError } from '#cli/system/errors.ts';
import type { Session } from '#cli/types/tools.ts';
import { SETUP_INPUT } from '#cli/commands/edits.ts';
import { GSPOT_FOLDER } from '#cli/config/system.ts';
import { openSession } from '#cli/engine/session.ts';
import { GSPOT_SCAN } from '#cli/config/manifests.ts';
import { compareText } from '#cli/system/text/order.ts';
import { runCheckPlan } from '#cli/engine/run/checks.ts';
import type { CommandResult } from '#cli/types/system.ts';
import { printProgress } from '#cli/engine/run/progress.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import type { InitOptions } from '#cli/types/generation.ts';
import { measureFolder } from '#cli/system/files/folders.ts';
import { copyRevision } from '#cli/engine/copies/revision.ts';
import { SETTINGS_FILE } from '#cli/config/repository/files.ts';
import { installTools } from '#cli/tools/installers/install.ts';
import { prepareScanCopy } from '#cli/repository/revisions/copy.ts';
import { linkEnvironments } from '#cli/engine/copies/dependencies.ts';
import { selectCheckCode } from '#cli/configurations/check-registry.ts';
import { runCancelableCommand } from '#cli/system/processes/signals.ts';
import { planInit, writeInitFiles } from '#cli/generation/setup/planner.ts';
import { formatScanText, buildScanReport } from '#cli/commands/scan/report.ts';
import { decodeCachedText, readOptionalBytes } from '#cli/system/files/reads.ts';
import type { InitFlags, ScanReport, CommandDefinition } from '#cli/types/commands.ts';
import { readUserRules, compareInstalledRules } from '#cli/generation/setup/carryover/installed-rules.ts';

import {
    SCAN_LEFT_OUT_NEEDS,
    SCAN_STOPPED_MESSAGE,
    SCAN_NO_FILES_MESSAGE,
    SCAN_SETTINGS_MESSAGE,
} from '#cli/config/commands/setup.ts';

function listCodeRunners(session: Session): string[] {
    const checks = session.scopes.flatMap((scope) => scope.configurations.flatMap(({ checks }) => checks));
    const running = checks.filter(({ needs }) => needs?.some((need) => SCAN_LEFT_OUT_NEEDS.has(need)) === true);
    return [...new Set(running.map(({ id }) => id))].toSorted(compareText);
}

async function runScanCommand(
    root: string,
    options: InitOptions,
    cancelSignal: AbortSignal,
): Promise<CommandResult<ScanReport>> {
    const bytes = readOptionalBytes(root, SETTINGS_FILE, SETTINGS_FILE);
    if ((bytes === undefined ? undefined : decodeCachedText(root, bytes, SETTINGS_FILE)) !== undefined)
        throw new GspotError('arguments', SCAN_SETTINGS_MESSAGE);
    using copy = await copyRevision(root, { kind: 'index' }, cancelSignal);
    await prepareScanCopy(root, copy.path, cancelSignal);
    const planned = await planInit(copy.path, options, GSPOT_SCAN, cancelSignal);
    using _session = planned.session;
    if (planned.detection.files.length === 0) throw new GspotError('arguments', SCAN_NO_FILES_MESSAGE);
    const userRules = await readUserRules(planned);
    await writeInitFiles(copy.path, { ...planned, pinPath: undefined });
    using session = await openSession(copy.path, { cancelSignal, startRunner: planned.session.startRunner });
    linkEnvironments(
        root,
        copy.path,
        session.scopes.map(({ path }) => path),
    );
    await installTools(session, {
        runsProjectInstall: false,
        rerun: GSPOT_SCAN,
    });
    const leftOut = listCodeRunners(session);
    const { report } = await runCheckPlan(session, {
        selectCheckCode,
        generation: CHECK_GENERATION,
        skip: leftOut,
        onProgress: printProgress,
    });
    const toolBytes = measureFolder(join(copy.path, GSPOT_FOLDER));
    const ruleRows = await compareInstalledRules(copy.path, userRules);
    const scan = buildScanReport({ planned, options, session, report, toolBytes, ruleRows, leftOut });
    return { text: formatScanText(scan), json: scan, exitCode: 0 };
}

export const SCAN_COMMAND: CommandDefinition<[], InitFlags, InitOptions> = {
    name: 'scan',
    ...SETUP_INPUT,
    run: async ({ root, template, level, configurations }) =>
        await runCancelableCommand(
            (cancelSignal) => runScanCommand(root, { template, level, configurations }, cancelSignal),
            SCAN_STOPPED_MESSAGE,
        ),
};
