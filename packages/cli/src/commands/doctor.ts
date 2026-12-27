import { join } from 'node:path';
import { styleText } from 'node:util';
import { remember } from '#cli/system/cache.ts';
import { findMisePin } from '#cli/tools/pins.ts';
import type { Tool } from '#cli/types/manifests.ts';
import { openSession } from '#cli/engine/session.ts';
import { compareText } from '#cli/system/text/order.ts';
import type { CommandResult } from '#cli/types/system.ts';
import cliPackage from '#cli-package' with { type: 'json' };
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { MISE_PRESENCE } from '#cli/tools/programs/mise.ts';
import { CI_FILES } from '#cli/config/generation/builders.ts';
import { readGspotPin } from '#cli/repository/projects/pin.ts';
import { INSTALL_REMINDER } from '#cli/config/commands/check.ts';
import { detectCiProvider } from '#cli/repository/setup/read.ts';
import { readToolInspection } from '#cli/tools/programs/inspect.ts';
import { listProgramPaths } from '#cli/system/processes/programs.ts';
import { listSubmodulePaths } from '#cli/repository/files/tracked.ts';
import { readHookRunnerStatus } from '#cli/tools/installers/hooks.ts';
import { readRuleFiles } from '#cli/generation/builders/rule-files.ts';
import type { Session, ToolFolders, ToolInspection } from '#cli/types/tools.ts';
import { MISE_PROGRAM, EXIT_FINDINGS, PYTHON_ENVIRONMENT_FOLDER } from '#cli/config/system.ts';
import { findMissingEnvironment, findMissingDependencies } from '#cli/engine/run/prerequisites.ts';
import { findTool, listToolNames, findMissingBuild, listDistinctTools } from '#cli/manifests/tools.ts';
import type { CiState, DoctorTool, DoctorReport, DoctorStates, CommandDefinition } from '#cli/types/commands.ts';
import { MISE_INSTALL_URL, AVAILABLE_TOOL_STATES, PROJECT_ENVIRONMENT_MESSAGE } from '#cli/config/tools/programs.ts';

import {
    NO_CI_TEXT,
    LABEL_WIDTH,
    VERSION_GAP,
    CI_OFF_NOTES,
    CI_FILE_SUFFIXES,
    TOOL_STATE_COLORS,
    INSTALL_TOOLS_MESSAGE,
} from '#cli/config/commands/lookup.ts';

function formatToolVersion(inspection: ToolInspection): string {
    const found = inspection.found ?? '';
    const want = inspection.want ?? '';
    if (inspection.state === 'outdated')
        return `${inspection.name} ${found} (below ${inspection.minimumVersion ?? want})`;
    if (inspection.state === 'newer') return `${inspection.name} ${found} (pinned ${want})`;
    return `${inspection.name} ${want === '' ? found : want}`.trim();
}

function formatTools(inspections: ToolInspection[]): string[] {
    const width = Math.max(...inspections.map((inspection) => formatToolVersion(inspection).length)) + VERSION_GAP;
    return inspections.map((inspection) => {
        const label = styleText(TOOL_STATE_COLORS[inspection.state], inspection.state.padEnd(LABEL_WIDTH), {
            stream: process.stdout,
        });
        return `  ${label} ${formatToolVersion(inspection).padEnd(width)} ${inspection.note ?? ''}`.trimEnd();
    });
}

function listCommandPrograms(session: Session): ReadonlySet<string> {
    return new Set(
        session.configuredChecks
            .filter(({ configuration }) => configuration === undefined)
            .flatMap(({ check }) => [check.tool ?? check.command?.[0], check.fix?.[0]])
            .filter((name) => name !== undefined),
    );
}

/**
Read the state of the program of each command check and of its fix, in the repository root where check runs them, so
that doctor reports a missing one as check does. gspot install does not install such a program, so its row names its
own help.
*/
async function readCommandTools(session: Session): Promise<Array<[string, DoctorTool]>> {
    return await Promise.all(
        [...listCommandPrograms(session)].map(async (name): Promise<[string, DoctorTool]> => {
            const tool: Tool = findTool(session.toolConfigurations, name) ?? {
                name,
                kind: 'program',
                system: true,
                installers: {},
            };
            const inspection = await readToolInspection(session, tool, session.root);
            const note = inspection.note ?? (AVAILABLE_TOOL_STATES.has(inspection.state) ? undefined : inspection.help);
            return [
                JSON.stringify(inspection),
                { ...inspection, ...(note !== undefined && { note }), kind: tool.kind },
            ];
        }),
    );
}

/**
Read the state of the tools that gspot install installs here: every npm and PyPI tool, and each mise tool whose checks
have a file to read, as install selects them.
*/
async function readScopeTools(session: Session): Promise<DoctorTool[]> {
    const checkTools = session.listHostTools();
    const pins = listDistinctTools(session.toolConfigurations).filter(
        (tool) =>
            findMissingBuild(tool) === undefined && (findMisePin(tool) === undefined || checkTools.has(tool.name)),
    );
    const lookups = session.scopes.flatMap(({ path: scopePath, configurations }) => {
        const toolNames = listToolNames(configurations);
        return pins
            .filter((tool) => toolNames.has(tool.name))
            .map(async (tool): Promise<[string, DoctorTool]> => {
                const search = { ...session, runsVersionCommand: true };
                const inspection = await readToolInspection(search, tool, join(session.root, scopePath));
                return [JSON.stringify(inspection), { ...inspection, kind: tool.kind }];
            });
    });
    const inspections = new Map([...(await Promise.all(lookups)), ...(await readCommandTools(session))]);
    return inspections
        .values()
        .toArray()
        .toSorted((left, right) => compareText(left.name, right.name));
}

async function readCiState(session: Session): Promise<CiState & { text: string }> {
    const ci = session.settings.ci;
    if (ci?.enabled === true) {
        const { provider } = ci;
        const file = CI_FILES[provider];
        return { enabled: true, provider, file, text: `${file}${CI_FILE_SUFFIXES[provider]}` };
    }
    const provider = await detectCiProvider(
        session.root,
        session.repository.files.map((file) => file.path),
    );
    return { enabled: false, provider, file: null, text: provider === null ? NO_CI_TEXT : CI_OFF_NOTES[provider] };
}

function listMissingEnvironments(session: Session): string[] {
    const scopes = session.configuredChecks
        .filter((planned) => findMissingEnvironment(session, planned) !== undefined)
        .map((planned) =>
            planned.scope.path === ''
                ? PYTHON_ENVIRONMENT_FOLDER
                : `${planned.scope.path}/${PYTHON_ENVIRONMENT_FOLDER}`,
        );
    return [...new Set(scopes)].toSorted((left, right) => compareText(left, right));
}

function listToolsWithoutMise(session: Session): ReadonlySet<string> {
    if (remember(session.toolCache, MISE_PRESENCE, MISE_PROGRAM, () => listProgramPaths(MISE_PROGRAM)[0] !== undefined))
        return new Set();
    const tools = listDistinctTools(session.toolConfigurations);
    return new Set(tools.filter((tool) => findMisePin(tool) !== undefined).map(({ name }) => name));
}

function listInstallLines(programs: DoctorTool[], states: DoctorStates): string[] {
    const installable = programs.filter(
        (tool) => !states.commandPrograms.has(tool.name) && !states.systemTools.has(tool.name),
    );
    const withoutMise = installable.filter((tool) => states.toolsWithoutMise.has(tool.name)).map(({ name }) => name);
    return [
        ...(withoutMise.length === 0
            ? []
            : [
                  `mise is not on PATH. Install mise (${MISE_INSTALL_URL}), or install these tools yourself: ${withoutMise.join(', ')}.`,
              ]),
        ...(installable.length === withoutMise.length ? [] : [INSTALL_TOOLS_MESSAGE]),
    ];
}

function formatDoctorReport(report: DoctorReport, states: DoctorStates): string {
    const programs = states.broken.filter((tool) => tool.kind === 'program');
    const systemTools = states.broken.filter((tool) => states.systemTools.has(tool.name));
    const aheadOfPin = report.tools.filter((tool) => tool.kind === 'program' && tool.state === 'newer');
    const packages = states.broken.filter(
        (tool) => tool.kind === 'package' && !states.systemTools.has(tool.name),
    ).length;
    const ready = report.tools.filter((tool) => tool.kind === 'program').length - programs.length;
    const lines = [
        ...formatTools([...programs, ...aheadOfPin]),
        ...listInstallLines(programs, states),
        ...systemTools.flatMap((tool) => tool.help ?? []),
        ...(packages === 0 ? [] : [`missing npm packages: ${String(packages)}${INSTALL_REMINDER}`]),
        `tools: ${String(ready)} ready`,
        ...report.environments.map(
            (path) =>
                `  ${styleText('red', 'missing'.padEnd(LABEL_WIDTH), { stream: process.stdout })} ${path}  ${PROJECT_ENVIRONMENT_MESSAGE}`,
        ),
        '',
        `hooks: ${states.hooks}`,
        ...report.submodules.map((path) => `submodule  ${path} (contents are not read)`),
        `ci: ${states.ci}`,
        `rule files: ${String(report.ruleFileCount)}`,
        `gspot      ${cliPackage.version}`,
        ...states.notes,
    ];
    return `${lines.join('\n')}\n`;
}

function listDoctorNotes(session: Session, mismatch: string | undefined): string[] {
    const notes = mismatch === undefined ? [] : [mismatch];
    const missingDependencies = new Set(
        session.configuredChecks.map((planned) => findMissingDependencies(session, planned)?.note),
    );
    for (const note of missingDependencies) if (note !== undefined) notes.push(note);
    const stale = CHECK_GENERATION.listStaleFiles(session, {});
    if (stale.length > 0) {
        const paths = stale.map(({ path }) => path);
        notes.push(`Run gspot install to update the generated files (${String(paths.length)}). ${paths.join(', ')}`);
    }
    return notes;
}

async function runDoctorCommand({ root }: ToolFolders): Promise<CommandResult> {
    using session = await openSession(root, { offline: true });
    const { text: hooksText, ...hooks } = await readHookRunnerStatus(session);
    const { text: ciText, ...ci } = await readCiState(session);
    const { version, mismatch } = await readGspotPin(
        root,
        session.repository.index.map(({ path }) => path),
    );
    const report: DoctorReport = {
        submodules: listSubmodulePaths(session.repository.index),
        tools: await readScopeTools(session),
        environments: listMissingEnvironments(session),
        hooks: { ready: hooks.ready, tool: hooks.tool ?? null, lines: hooks.lines ?? [] },
        ci,
        ruleFileCount: readRuleFiles(session).length,
        pin: version ?? null,
    };
    const notes = listDoctorNotes(session, mismatch);
    const broken = report.tools.filter((tool) => !AVAILABLE_TOOL_STATES.has(tool.state) || tool.path === undefined);
    const isReady = hooks.ready && report.environments.length === 0 && broken.length === 0 && notes.length === 0;
    return {
        text: formatDoctorReport(report, {
            hooks: hooksText,
            ci: ciText,
            broken,
            commandPrograms: listCommandPrograms(session),
            systemTools: new Set(
                session.toolConfigurations.flatMap(({ tools }) =>
                    tools.filter((tool) => tool.system === true).map((tool) => tool.name),
                ),
            ),
            toolsWithoutMise: listToolsWithoutMise(session),
            notes,
        }),
        json: { ...report, notes },
        exitCode: isReady ? 0 : EXIT_FINDINGS,
    };
}

export const DOCTOR_COMMAND: CommandDefinition = {
    name: 'doctor',
    run: runDoctorCommand,
};
