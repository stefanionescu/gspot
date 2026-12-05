import { existsSync } from 'node:fs';
import { join, posix } from 'node:path';
import type { Scope } from '#cli/types/settings.ts';
import { GSPOT_FOLDER } from '#cli/config/system.ts';
import { joinScope } from '#cli/repository/scopes.ts';
import { readBytes } from '#cli/system/files/reads.ts';
import { compareText } from '#cli/system/text/order.ts';
import { createCheckCopy } from '#cli/engine/copies/files.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { runCheckTool } from '#cli/engine/run/tool-runs/tool.ts';
import { listMatchingPaths } from '#cli/system/files/folders.ts';
import type { Session, RuleExplanations } from '#cli/types/tools.ts';
import { SETTING_PLACEHOLDER } from '#cli/config/repository/files.ts';
import { fillSettingGlobs } from '#cli/repository/files/selection.ts';
import { escapeGlob, buildPathMatcher } from '#cli/system/patterns.ts';
import { buildCommandSetup } from '#cli/engine/run/tool-runs/launch.ts';
import type { CheckFinding, CheckSession } from '#cli/types/engine/run.ts';
import type { GeneratorRun, GeneratorOutput } from '#cli/types/configurations/shared.ts';
import { GENERATOR_OUTPUT_RULES, GENERATOR_IGNORED_FOLDERS } from '#cli/config/configurations/shared.ts';
import { expandCommand, getScalarSetting, buildFileCommandLines } from '#cli/engine/run/tool-runs/placeholders.ts';

function listMissingOutputs(session: CheckSession, outputs: GeneratorOutput[], commandText: string): CheckFinding[] {
    return outputs
        .filter((target) => !existsSync(join(session.root, target.path)))
        .map((output) => ({
            file: output.path,
            line: 1,
            rule: GENERATOR_OUTPUT_RULES.missing,
            message: `The file ${output.path} does not exist; run ${commandText} and commit what it writes.`,
        }));
}

function listUntrackedOutputs(
    session: CheckSession,
    planned: PlannedCheck,
    named: string[],
    excluded: string[],
): CheckFinding[] {
    const scopePath = planned.scope.path;
    const tracked = new Set(session.repository.index.map(({ path }) => path));
    return named.length === 0
        ? []
        : listMatchingPaths(join(session.root, scopePath), [...named, ...excluded])
              .map((path) => joinScope(scopePath, path))
              .filter((path) => !tracked.has(path))
              .toSorted((left, right) => compareText(left, right))
              .map((path) => ({
                  file: path,
                  line: 1,
                  rule: GENERATOR_OUTPUT_RULES.untracked,
                  message: `${path} is not tracked. Commit it, so the other checks and this check can read it.`,
              }));
}

function readOutputContents({
    root,
    scopePath,
    patterns,
    targets,
    excluded,
}: {
    root: string;
    scopePath: string;
    patterns: string[];
    targets: GeneratorOutput[];
    excluded: string[];
}): Map<string, Buffer> {
    const cwd = join(root, scopePath);
    return new Map([
        ...listMatchingPaths(cwd, [...patterns, ...excluded]).map((path): [string, Buffer] => [
            joinScope(scopePath, path),
            readBytes(cwd, path),
        ]),
        ...targets.map((target): [string, Buffer] => [target.path, readBytes(root, target.path)]),
    ]);
}

function stripScopePrefix(path: string, scopePath: string): string {
    const prefix = path.startsWith('**/') ? '**/' : '';
    const relativePath = path.slice(prefix.length);
    return scopePath !== '' && relativePath.startsWith(`${scopePath}/`)
        ? `${prefix}${relativePath.slice(scopePath.length + 1)}`
        : path;
}

function planGeneratorRun(session: CheckSession, planned: PlannedCheck): GeneratorRun | undefined {
    const folders = { root: session.root, cwd: join(session.root, planned.scope.path) };
    const values = buildCommandSetup(session, planned, folders).substitutions;
    const declaration = planned.check.command ?? [];
    const command = expandCommand(session, planned, declaration, values);
    if (command.length === 0) return undefined;

    const { listed, named } = listGeneratorOutputs(session, planned.scope, planned.check.generator_outputs ?? []);
    if (listed.length === 0) return undefined;
    const targets = listed.filter((output) => output.kind !== 'pattern');
    const patterns = listed.filter((output) => output.kind === 'pattern').map((output) => output.path);
    const isMatched = buildPathMatcher(patterns);
    const selected = planned.files
        .map((file) => posix.relative(planned.scope.path, file.path))
        .filter((path) => isMatched(path));

    const commandText = command.filter((argument) => typeof argument === 'string').join(' ');
    return { substitutions: values, commandText, declaration, patterns, named, targets, selected };
}

/**
List the outputs of a check in one scope, with the setting placeholders filled from that scope. A pattern that a setting
names is matched in the scope folder, so it loses the scope prefix of the setting, and it is listed in named too.
*/
export function listGeneratorOutputs(
    session: Session,
    scope: Scope,
    outputs: readonly GeneratorOutput[],
): { listed: GeneratorOutput[]; named: string[] } {
    const named: string[] = [];
    const generatorOutputs = outputs.flatMap((output): GeneratorOutput[] => {
        const { kind, path: pattern } = output;
        if (kind !== 'pattern') {
            const path = pattern.replaceAll(SETTING_PLACEHOLDER, (_placeholder, name: string) =>
                getScalarSetting(session, scope, name),
            );
            return path === '' ? [] : [{ kind, path }];
        }
        const isNamed = pattern.matchAll(SETTING_PLACEHOLDER).toArray().length > 0;
        const paths = fillSettingGlobs(pattern, scope.settings.valuesByKey).map((glob) =>
            isNamed ? stripScopePrefix(glob, escapeGlob(scope.path)) : glob,
        );
        if (isNamed) named.push(...paths);
        return paths.map((path) => ({ kind, path }));
    });
    return { listed: generatorOutputs, named };
}

export async function checkGeneratorOutputs(session: CheckSession, planned: PlannedCheck): Promise<CheckFinding[]> {
    const run = planGeneratorRun(session, planned);
    if (run === undefined) return [];
    const { substitutions: values, commandText, declaration, patterns, targets, selected } = run;
    const excluded = [...GENERATOR_IGNORED_FOLDERS, GSPOT_FOLDER].map((name) => `!**/${name}/**`);
    const untracked = listUntrackedOutputs(session, planned, run.named, excluded);
    if (untracked.length > 0) return untracked;
    if (targets.length + selected.length === 0) return [];
    const missing = listMissingOutputs(session, targets, commandText);
    if (missing.length > 0) return missing;
    using folder = await createCheckCopy(
        session,
        planned,
        targets.map((target) => target.path),
    );
    const cwd = join(folder.path, planned.scope.path);
    const outputFiles = { root: folder.path, scopePath: planned.scope.path, patterns, targets, excluded };
    const stdoutPaths = new Set(targets.filter((target) => target.kind === 'stdout').map((target) => target.path));
    const before = new Map(
        readOutputContents(outputFiles)
            .entries()
            .map(([path, bytes]): [string, Buffer] => [
                path,
                stdoutPaths.has(path) ? Buffer.from(bytes.toString('utf8').trim()) : bytes,
            ]),
    );
    const commandArguments = expandCommand(session, planned, declaration, { ...values, root: folder.path });
    const commands = buildFileCommandLines(commandArguments, selected);
    let stdout = '';
    for (const commandLine of commands) {
        const result = await runCheckTool(session, planned, commandLine.commandArguments, { cwd, exitCodes: [] });
        stdout = result.stdout;
    }
    const after = readOutputContents(outputFiles);
    for (const path of stdoutPaths) after.set(path, Buffer.from(stdout.trim()));
    return [...new Set([...before.keys(), ...after.keys()])]
        .filter((path) => {
            const was = before.get(path);
            const now = after.get(path);
            return was === undefined || now === undefined || !was.equals(now);
        })
        .toSorted((left, right) => compareText(left, right))
        .map((path) => ({
            file: path,
            line: 1,
            rule: GENERATOR_OUTPUT_RULES.stale,
            message: `Running ${commandText} changes this generated file; commit what it writes.`,
        }));
}

export const GENERATOR_OUTPUT_EXPLANATIONS = {
    [GENERATOR_OUTPUT_RULES.stale]: {
        description: 'Each committed file holds what the generator command writes now.',
        why: 'A stale file describes code or a schema that has changed since.',
        fix: 'Run the generator command, and commit the new file after you read the diff.',
        example: 'A schema change without the new generated file reports `stale`.',
    },
    [GENERATOR_OUTPUT_RULES.missing]: {
        description: 'Each file that the check compares with the generator output exists.',
        why: 'The code and the checks that read the file need it in the repository.',
        fix: 'Run the generator command, then add the file to Git.',
        example: 'A deleted types file that the generator writes reports `missing`.',
    },
    [GENERATOR_OUTPUT_RULES.untracked]: {
        description: 'Git tracks each file that the generator writes.',
        why: 'A file that only one clone holds differs between clones, and the checks read the committed one.',
        fix: 'Add the file with `git add`, and commit it.',
        example: 'A generated migration that nobody added to Git reports `untracked`.',
    },
} as const satisfies RuleExplanations;
