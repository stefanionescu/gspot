import { getExtension } from '#cli/system/paths.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import type { DetectionSummary } from '#cli/types/generation.ts';
import { buildFileMatcher } from '#cli/repository/files/selection.ts';

import {
    CI_LABEL,
    OWN_HOOKS,
    HOOKS_LABEL,
    GROUP_LABELS,
    LEAVES_LABEL,
    SCOPES_LABEL,
    ANY_FILE_GLOB,
    NOTHING_FOUND,
    REPLACES_LABEL,
    AGENT_FILES_LABEL,
    NOT_CHECKED_LABEL,
    PROJECT_FILE_NOTE,
    LINT_FOLDERS_LABEL,
    LINT_SETUP_MESSAGE,
    DETECTION_GAP_WIDTH,
    DETECTION_LABEL_WIDTH,
    UNCHECKED_FILES_SHOWN,
} from '#cli/config/commands/setup.ts';

function formatRow(label: string, names: readonly string[]): string | undefined {
    if (names.length === 0) return undefined;
    return `${label.padEnd(DETECTION_LABEL_WIDTH)} ${names.join(' '.repeat(DETECTION_GAP_WIDTH))}`;
}

function formatDetectedTools(summary: DetectionSummary): Array<string | undefined> {
    const { repositorySetup } = summary;
    const hooks = repositorySetup.hooks.map((hook) => {
        const location = hook.files.length === 0 ? hook.path : `${hook.path}/  ${hook.files.join(', ')}`;
        return `${location} (${hook.kind === 'husky' ? 'husky' : OWN_HOOKS})`;
    });
    const lint = repositorySetup.lintFolders.map((folder) => `${folder}/`);
    const agents = [...repositorySetup.agentFiles, ...repositorySetup.ruleFolders.map((folder) => `${folder}/`)];
    const { ci } = repositorySetup;
    return [
        formatRow(HOOKS_LABEL, hooks.length > 0 ? hooks : [NOTHING_FOUND]),
        formatRow(CI_LABEL, ci.length > 0 ? ci : [NOTHING_FOUND]),
        formatRow(AGENT_FILES_LABEL, agents),
        formatRow(LINT_FOLDERS_LABEL, lint.length > 0 ? [...lint, LINT_SETUP_MESSAGE] : []),
    ];
}

function formatUncheckedFiles(summary: DetectionSummary): string[] {
    const matchers = readConfigurations()
        .values()
        .flatMap((configuration) => [
            configuration.files,
            ...configuration.checks.flatMap((check) => check.files ?? []),
        ])
        .map((files) => buildFileMatcher({ ...files, paths: files.paths.filter((path) => !ANY_FILE_GLOB.test(path)) }))
        .toArray();
    const files = summary.files.filter((file) => file.kind === 'source' && matchers.every((matches) => !matches(file)));
    const extensions = [...new Set(files.map((file) => getExtension(file.path)))].filter(
        (extension) => extension !== '',
    );
    return extensions.flatMap((extension) =>
        files
            .filter((file) => getExtension(file.path) === extension)
            .slice(0, UNCHECKED_FILES_SHOWN)
            .map(
                (file) =>
                    `${NOT_CHECKED_LABEL.padEnd(DETECTION_LABEL_WIDTH)} ${file.path} (no configuration reads ${extension} files)`,
            ),
    );
}

function formatConflictingConfigs(summary: DetectionSummary): string[] {
    const lines = [formatRow(REPLACES_LABEL, summary.ownedTools), formatRow(LEAVES_LABEL, summary.unownedTools)].filter(
        (line) => line !== undefined,
    );
    return lines.length === 0 ? [] : [...lines, ''];
}

export function formatDetection(summary: DetectionSummary): string {
    const detected = summary.detected.filter((evidence) => !evidence.configuration.always_selected);
    const languages = detected
        .filter((evidence) => evidence.configuration.group === 'language')
        .map((evidence) =>
            evidence.count === undefined
                ? `${evidence.configuration.name} (${evidence.evidence})`
                : `${evidence.configuration.name} ${String(evidence.count)}`,
        );
    const paths = summary.scopes.map(({ path }) => path).filter((path) => path !== '');
    if (summary.scopes.length > 1) paths.push(PROJECT_FILE_NOTE);
    const rows = [
        formatRow(GROUP_LABELS.language.toLowerCase(), languages),
        ...formatUncheckedFiles(summary),
        ...Object.entries(GROUP_LABELS)
            .filter(([group]) => group !== 'language' && group !== 'general')
            .map(([group, label]) => {
                const rowLabel = label.toLowerCase();
                const names = detected
                    .filter((evidence) => evidence.configuration.group === group)
                    .map((evidence) => `${evidence.configuration.name}  ${evidence.evidence}`);
                return formatRow(rowLabel, names);
            }),
        formatRow(SCOPES_LABEL, paths),
        ...formatDetectedTools(summary),
    ].filter((line) => line !== undefined);
    return [
        `reading ${summary.files.length.toLocaleString('en-US')} ${summary.files.length === 1 ? 'file' : 'files'}: tracked, and untracked but not ignored`,
        '',
        ...rows,
        '',
        ...formatConflictingConfigs(summary),
    ].join('\n');
}
