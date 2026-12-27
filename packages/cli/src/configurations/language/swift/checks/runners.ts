import { join, relative } from 'node:path';
import { remember } from '#cli/system/cache.ts';
import type { Session } from '#cli/types/tools.ts';
import { PRIVATE_FILE } from '#cli/config/system.ts';
import type { FileSystem } from '#cli/types/system.ts';
import { convertToPosixPath } from '#cli/system/paths.ts';
import { runCheckTool } from '#cli/engine/run/tool-runs/tool.ts';
import { assertToolFindings } from '#cli/engine/run/tool-runs/failures.ts';
import type { PlannedCheck, CheckFinding, CheckSession } from '#cli/types/engine.ts';
import type { SwiftBuildPlan, SwiftBuildOutput } from '#cli/types/configurations/language.ts';
import { prepareBuild, acquireBuildLock } from '#cli/configurations/language/swift/checks/cache.ts';
import { listRootPrefixes, stripRootPrefixes, buildRootRelativePath } from '#cli/engine/outputs/paths.ts';

import {
    RULE_SUFFIX,
    SWIFTC_CALL,
    MESSAGE_LINE,
    RESPONSE_FILE,
    REPORTED_LEVELS,
    XCODE_CLEAN_ACTION,
    MACOS_PRIVATE_PREFIX,
} from '#cli/config/configurations/swift/build.ts';

const SWIFT_BUILD_OUTPUTS = Symbol('swift build outputs');

function expandResponseFiles(line: string, folder: string, fileSystem: FileSystem): string {
    if (!line.includes(SWIFTC_CALL)) return line;
    const base = folder.replaceAll(MACOS_PRIVATE_PREFIX, '');
    return line.replaceAll(RESPONSE_FILE, (token, path: string) => {
        const source = path.replaceAll(MACOS_PRIVATE_PREFIX, '');
        const content = fileSystem.read(convertToPosixPath(relative(base, source)));
        return content === undefined ? token : content.bytes.toString('utf8').trim().replaceAll('\n', ' ');
    });
}

/**
The Swift build log keeps paths in the copy for analysis. Diagnostics use the original root. A callback keeps dollar
signs in the root literal.
*/
export function restoreSourcePaths(output: string, source: string, root: string): string {
    const from = source.replaceAll(MACOS_PRIVATE_PREFIX, '');
    const to = root.replaceAll(MACOS_PRIVATE_PREFIX, '');
    return output.replaceAll(from, () => to);
}

/**
Swift tools print absolute paths. Make paths in findings and messages relative to the project root,
including paths outside it, which start with `../`.
*/
export function parseOutputFindings(
    session: Session,
    output: string,
    { levels, defaultRule }: { levels: ReadonlySet<string>; defaultRule: string },
): CheckFinding[] {
    const root = convertToPosixPath(session.root.replaceAll(MACOS_PRIVATE_PREFIX, ''));
    const prefixes = listRootPrefixes(root);
    return [...new Set(output.split('\n'))]
        .flatMap((line) => {
            const groups = MESSAGE_LINE.exec(line)?.groups;
            return groups === undefined || !levels.has(groups['level'] ?? '') ? [] : [groups];
        })
        .map((groups): CheckFinding => {
            const text = groups['text'] ?? '';
            const { rule = defaultRule, text: message = text } = RULE_SUFFIX.exec(text)?.groups ?? {
                rule: defaultRule,
                text,
            };
            return {
                file: buildRootRelativePath(groups['file'] ?? '', root, root),
                line: Number(groups['line']),
                column: Number(groups['column']),
                rule,
                message: stripRootPrefixes(message, prefixes),
            };
        });
}

export async function runSwiftBuild(
    session: CheckSession,
    planned: PlannedCheck,
    plan: SwiftBuildPlan,
    { clean }: { clean: boolean },
): Promise<SwiftBuildOutput> {
    const key = JSON.stringify([plan.folder, clean]);
    return remember(session.cache, SWIFT_BUILD_OUTPUTS, key, async (): Promise<SwiftBuildOutput> => {
        using _lock = await acquireBuildLock(plan.folder, session.cancelSignal);
        const { fileSystem, source } = prepareBuild(session.root, planned.files, plan.folder);
        if (clean && plan.kind === 'package') {
            fileSystem.deleteTree(convertToPosixPath(relative(plan.folder, plan.scratch)));
        }
        const [program, ...commandArguments] = plan.command as [string, ...string[]];
        const isCleanXcode = clean && plan.kind === 'xcode';
        const cwd = join(source, planned.scope.path);
        const result = await runCheckTool(
            session,
            planned,
            [program, ...(isCleanXcode ? [XCODE_CLEAN_ACTION] : []), ...commandArguments],
            { cwd },
        );
        const output = `${result.stdout}\n${result.stderr}`
            .split('\n')
            .map((line) => expandResponseFiles(line, plan.folder, fileSystem).replaceAll(MACOS_PRIVATE_PREFIX, ''))
            .join('\n');
        const log = convertToPosixPath(relative(plan.folder, plan.log));
        fileSystem.write(log, { bytes: Buffer.from(output), mode: PRIVATE_FILE });
        return { output, code: result.code, source, fileSystem };
    });
}

export async function runCopiedTool(
    session: CheckSession,
    planned: PlannedCheck,
    run: { source: string; command: string[]; defaultRule: string; tool: string },
): Promise<CheckFinding[]> {
    const result = await runCheckTool(session, planned, run.command, {
        cwd: join(run.source, planned.scope.path),
    });
    const text = `${result.stdout}\n${result.stderr}`.replaceAll(MACOS_PRIVATE_PREFIX, '');
    const output = restoreSourcePaths(text, run.source, session.root);
    const found = parseOutputFindings(session, output, {
        levels: REPORTED_LEVELS,
        defaultRule: run.defaultRule,
    });
    return assertToolFindings(result, found, run.tool);
}
