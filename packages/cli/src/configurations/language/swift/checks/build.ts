import { existsSync } from 'node:fs';
import { sep, join, isAbsolute } from 'node:path';
import { PRIVATE_FILE } from '#cli/config/system.ts';
import { assertToolFindings } from '#cli/engine/run/tool-runs/failures.ts';
import { planSwiftBuild } from '#cli/configurations/language/swift/checks/cache.ts';
import type { CheckCode, PlannedCheck, CheckFinding, CheckSession } from '#cli/types/engine.ts';
import { runSwiftBuild, parseOutputFindings } from '#cli/configurations/language/swift/checks/runners.ts';

import {
    BUILD_LEVELS,
    COMPILER_RULE,
    WARNING_LEVELS,
    SWIFT_BUILD_NAME,
    MACOS_PRIVATE_PATH,
    XCODE_WARNINGS_MARKER,
} from '#cli/config/configurations/swift/build.ts';

/**
Build the package or the Xcode scheme, and report the compiler errors. A package build passes `-warnings-as-errors`.
An Xcode build cannot: a build setting on the command line reaches the package dependencies too, which Xcode compiles
with `-suppress-warnings`, and the compiler refuses both options together. So an Xcode build reports each warning in a
repository file as a finding. An incremental build prints a warning only for a file that it compiles again, so a run
with warnings leaves a marker, and the next run builds from clean.
*/
async function checkSwiftBuild(session: CheckSession, planned: PlannedCheck): Promise<CheckFinding[]> {
    const plan = planSwiftBuild(session, planned);
    const hasWarningMarker = plan.kind === 'xcode' && existsSync(join(plan.folder, XCODE_WARNINGS_MARKER));
    const { output, code, source, fileSystem } = await runSwiftBuild(session, planned, plan, {
        clean: hasWarningMarker,
    });
    const restored = output.replaceAll(
        source.replaceAll(MACOS_PRIVATE_PATH, (_match, before: string, folder: string) => `${before}/${folder}/`),
        () =>
            session.root.replaceAll(
                MACOS_PRIVATE_PATH,
                (_match, before: string, folder: string) => `${before}/${folder}/`,
            ),
    );
    const errors = parseOutputFindings(session, restored, {
        levels: BUILD_LEVELS,
        defaultRule: COMPILER_RULE,
    });
    const warnings =
        plan.kind === 'xcode'
            ? parseOutputFindings(session, restored, {
                  levels: WARNING_LEVELS,
                  defaultRule: COMPILER_RULE,
              }).filter(
                  ({ file }) =>
                      !(file === '..' || isAbsolute(file) || file.startsWith('../') || file.startsWith(`..${sep}`)),
              )
            : [];
    if (warnings.length > 0) fileSystem.write(XCODE_WARNINGS_MARKER, { bytes: Buffer.alloc(0), mode: PRIVATE_FILE });
    else if (hasWarningMarker) fileSystem.deleteFile(XCODE_WARNINGS_MARKER);
    return assertToolFindings({ code, stdout: restored, stderr: '' }, [...errors, ...warnings], SWIFT_BUILD_NAME);
}

export const SWIFT_BUILD_CHECKS: Readonly<Record<string, CheckCode>> = {
    'swift/build': { check: checkSwiftBuild },
};
