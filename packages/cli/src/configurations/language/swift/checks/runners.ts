import { join, relative } from 'node:path';
import { remember } from '#cli/system/cache.ts';
import type { Files } from '#cli/types/system.ts';
import type { Session } from '#cli/types/tools.ts';
import { PRIVATE_FILE } from '#cli/config/system.ts';
import { convertToPosixPath } from '#cli/system/paths.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { runCheckTool } from '#cli/engine/run/tool-runs/tool.ts';
import { assertToolFindings } from '#cli/engine/run/tool-runs/failures.ts';
import type { CheckFinding, CheckSession } from '#cli/types/engine/run.ts';
import type { SwiftBuildPlan, SwiftBuildOutput } from '#cli/types/configurations/language.ts';
import { prepareBuild, acquireBuildLock } from '#cli/configurations/language/swift/checks/cache.ts';
import { listRootPrefixes, stripRootPrefixes, buildRootRelativePath } from '#cli/engine/outputs/paths.ts';

import {
    RULE_SUFFIX,
    SWIFTC_CALL,
    MESSAGE_LINE,
    RESPONSE_FILE,
    REPORTED_LEVELS,
    MACOS_PRIVATE_PATH,
    XCODE_CLEAN_ACTION,
} from '#cli/config/configurations/swift/build.ts';

const SWIFT_BUILD_OUTPUTS = Symbol('swift build outputs');

function expandResponseFiles(line: string, folder: string, files: Files): string {
    if (!line.includes(SWIFTC_CALL)) return line;
    return line.replaceAll(RESPONSE_FILE, (token, path: string) => {
        const base = stripPrivatePrefix(folder);
        const source = stripPrivatePrefix(path);
        const content = files.read(convertToPosixPath(relative(base, source)));
        return content === undefined ? token : content.bytes.toString('utf8').trim().replaceAll('\n', ' ');
    });
}

export function stripPrivatePrefix(text: string): string {
    return text.replaceAll(MACOS_PRIVATE_PATH, (_match, before: string, folder: string) => `${before}/${folder}/`);
}

export function restoreSourcePaths(output: string, source: string, root: string): string {
    return output.replaceAll(stripPrivatePrefix(source), () => stripPrivatePrefix(root));
}

/**
Report each distinct line of Swift tool output at one of `levels`. A message that ends in a rule in parentheses reports
that rule, and any other message the default rule. Paths of the root, in the file and in the message, become relative to
it, as parseOutput gives them, so a file outside the root starts with `../`. The line pattern matches only absolute
paths, so the root also serves as the cwd of buildRootRelativePath.
*/
export function parseOutputFindings(
    session: Session,
    output: string,
    { levels, defaultRule }: { levels: ReadonlySet<string>; defaultRule: string },
): CheckFinding[] {
    const root = convertToPosixPath(stripPrivatePrefix(session.root));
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
        const { files, source } = prepareBuild(session.root, planned.files, plan.folder);
        if (clean && plan.kind === 'package') files.deleteTree(convertToPosixPath(relative(plan.folder, plan.scratch)));
        const [program, ...commandArguments] = plan.commandArguments as [string, ...string[]];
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
            .map((line) => stripPrivatePrefix(expandResponseFiles(line, plan.folder, files)))
            .join('\n');
        const log = convertToPosixPath(relative(plan.folder, plan.log));
        files.write(log, { bytes: Buffer.from(output), mode: PRIVATE_FILE });
        return { output, code: result.code, source, files };
    });
}

export async function runCopiedTool(
    session: CheckSession,
    planned: PlannedCheck,
    run: { source: string; commandArguments: string[]; defaultRule: string; tool: string },
): Promise<CheckFinding[]> {
    const result = await runCheckTool(session, planned, run.commandArguments, {
        cwd: join(run.source, planned.scope.path),
    });
    const output = restoreSourcePaths(
        stripPrivatePrefix(`${result.stdout}\n${result.stderr}`),
        run.source,
        session.root,
    );
    const found = parseOutputFindings(session, output, {
        levels: REPORTED_LEVELS,
        defaultRule: run.defaultRule,
    });
    return assertToolFindings(result, found, run.tool);
}
