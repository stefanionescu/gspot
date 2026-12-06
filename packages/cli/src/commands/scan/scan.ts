import { join } from 'node:path';
import { GspotError } from '#cli/system/errors.ts';
import type { Session } from '#cli/types/tools.ts';
import { GSPOT_FOLDER } from '#cli/config/system.ts';
import { openSession } from '#cli/engine/session.ts';
import { GSPOT_SCAN } from '#cli/config/manifests.ts';
import { compareText } from '#cli/system/text/order.ts';
import { runCheckPlan } from '#cli/engine/run/checks.ts';
import type { CommandResult } from '#cli/types/system.ts';
import { printProgress } from '#cli/engine/run/progress.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { CHECK_CODE } from '#cli/configurations/registry.ts';
import { measureFolder } from '#cli/system/files/folders.ts';
import { copyRevision } from '#cli/engine/copies/revision.ts';
import { listHostCheckTools } from '#cli/engine/plan/tools.ts';
import { SETTINGS_FILE } from '#cli/config/repository/files.ts';
import { installTools } from '#cli/tools/installers/install.ts';
import { prepareScanCopy } from '#cli/repository/revisions/copy.ts';
import { linkEnvironments } from '#cli/engine/copies/dependencies.ts';
import { runCancelableCommand } from '#cli/system/processes/signals.ts';
import { planInit, writeInitFiles } from '#cli/generation/setup/planner.ts';
import type { ScanReport, CommandDefinition } from '#cli/types/commands.ts';
import { formatScanText, buildScanReport } from '#cli/commands/scan/report.ts';
import { checkGeneratorOutputs } from '#cli/configurations/generator-outputs.ts';
import { decodeCachedText, readOptionalBytes } from '#cli/system/files/reads.ts';
import { GENERATOR_OUTPUT_EXPLANATIONS } from '#cli/config/configurations/shared.ts';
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

async function runScanCommand(root: string, cancelSignal: AbortSignal): Promise<CommandResult<ScanReport>> {
    const bytes = readOptionalBytes(root, SETTINGS_FILE, SETTINGS_FILE);
    if ((bytes === undefined ? undefined : decodeCachedText(root, bytes, SETTINGS_FILE)) !== undefined)
        throw new GspotError('arguments', SCAN_SETTINGS_MESSAGE);
    using copy = await copyRevision(root, { kind: 'index' }, cancelSignal);
    await prepareScanCopy(root, copy.path, cancelSignal);
    const planning = await planInit(copy.path, {}, GSPOT_SCAN);
    if (planning.detection.files.length === 0) throw new GspotError('arguments', SCAN_NO_FILES_MESSAGE);
    const userRules = await readUserRules(planning);
    await writeInitFiles(copy.path, { ...planning, pinPath: undefined });
    using session = await openSession(copy.path, { cancelSignal, startRunner: planning.session.startRunner });
    linkEnvironments(
        root,
        copy.path,
        session.scopes.map(({ path }) => path),
    );
    await installTools(session, {
        checkTools: listHostCheckTools(session),
        runsProjectInstall: false,
        rerun: GSPOT_SCAN,
    });
    const leftOut = listCodeRunners(session);
    const { report } = await runCheckPlan(session, {
        selectCheckCode: (check) =>
            CHECK_CODE[check.id] ??
            (check.generator_outputs === undefined
                ? undefined
                : { check: checkGeneratorOutputs, explanations: GENERATOR_OUTPUT_EXPLANATIONS }),
        generation: CHECK_GENERATION,
        skip: leftOut,
        onProgress: printProgress,
    });
    const toolBytes = measureFolder(join(copy.path, GSPOT_FOLDER));
    const ruleRows = await compareInstalledRules(copy.path, userRules);
    const scan = buildScanReport({ planning, session, report, toolBytes, ruleRows, leftOut });
    return { text: formatScanText(scan), json: scan, exitCode: 0 };
}

export const SCAN_COMMAND: CommandDefinition<[]> = {
    name: 'scan',
    run: async ({ root }) =>
        await runCancelableCommand((cancelSignal) => runScanCommand(root, cancelSignal), SCAN_STOPPED_MESSAGE),
};
