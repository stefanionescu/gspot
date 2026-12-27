import { posix } from 'node:path';
import type { Session } from '#cli/types/tools.ts';
import { FILE_PLACEHOLDER } from '#cli/config/engine.ts';
import type { TrackedFile } from '#cli/types/repository.ts';
import { listCheckedFiles } from '#cli/engine/plan/files.ts';
import { readTrackedText } from '#cli/system/files/reads.ts';
import type { ComposeDeclaration } from '#cli/types/parsers.ts';
import { YAML_EXTENSIONS } from '#cli/config/parsers/formats.ts';
import { parseCheckedFile } from '#cli/configurations/syntax.ts';
import { parseComposeFile } from '#cli/parsers/formats/compose.ts';
import { runCommandBatches } from '#cli/engine/run/tool-runs/check.ts';
import { DOCKERIGNORE, DOCKERFILE_NAME } from '#cli/config/repository/files.ts';
import type { CheckCode, CheckResult, PlannedCheck, CheckSession } from '#cli/types/engine.ts';
import type { ComposeFiles, ComposeDocuments } from '#cli/types/configurations/infrastructure.ts';
import { COMPOSE_CHECK, COMPOSE_OVERRIDE, COMPOSE_FILE_FLAG } from '#cli/config/configurations/docker.ts';

function findComposeBase(file: TrackedFile, files: TrackedFile[]): TrackedFile {
    const baseName = COMPOSE_OVERRIDE.exec(posix.basename(file.path))?.groups?.['base'];
    if (baseName === undefined) return file;
    const folder = posix.dirname(file.path);
    const names = new Set(YAML_EXTENSIONS.map((suffix) => `${baseName}${suffix}`));
    return files.find(({ path }) => posix.dirname(path) === folder && names.has(posix.basename(path))) ?? file;
}

function listComposeFiles(planned: PlannedCheck): ComposeFiles[] {
    const check = planned.configuration?.checks.find(({ id }) => id === COMPOSE_CHECK);
    if (check === undefined) throw new Error(`Missing ${COMPOSE_CHECK} in the Docker configuration.`);
    const files = listCheckedFiles({ ...planned, check });
    const groups = new Map<string, ComposeFiles>();
    for (const file of files) {
        const project = findComposeBase(file, files);
        const group = groups.get(project.path) ?? { last: project, before: [] };
        if (file !== project) {
            group.before.push(group.last);
            group.last = file;
        }
        groups.set(project.path, group);
    }
    return groups.values().toArray();
}

function listBuildContexts(declarations: ComposeDeclaration[], folder: string): Array<[string, string[]]> {
    return Map.groupBy(declarations, ({ name }) => name)
        .values()
        .flatMap((service) => {
            const builds = service.flatMap(({ service: { build } }) => (build === undefined ? [] : [build]));
            if (builds.length === 0) return [];
            const buildContexts = builds.flatMap(({ context }) =>
                context === undefined ? [] : [posix.join(folder, context)],
            );
            const contexts = buildContexts.length === 0 ? [folder] : buildContexts;
            const dockerfileNames = builds.flatMap(({ dockerfile }) => (dockerfile === undefined ? [] : [dockerfile]));
            const names = dockerfileNames.length === 0 ? [DOCKERFILE_NAME] : dockerfileNames;
            const ignores = contexts.map((context) => posix.join(context, DOCKERIGNORE));
            return contexts.flatMap((context) =>
                names.map((name): [string, string[]] => [posix.join(context, name), ignores]),
            );
        })
        .toArray();
}

async function checkCompose(session: CheckSession, planned: PlannedCheck): Promise<CheckResult> {
    if (planned.check.command === undefined) throw new Error(`${planned.check.id} has check code but no command.`);
    const checkCommand = planned.check.command;
    const groups = listComposeFiles(planned);
    return runCommandBatches(
        session,
        planned,
        groups.map(({ last, before }) => {
            const command = checkCommand.flatMap((argument) =>
                argument === FILE_PLACEHOLDER
                    ? [
                          ...before.flatMap(({ path }) => [
                              posix.relative(planned.scope.path, path),
                              COMPOSE_FILE_FLAG,
                          ]),
                          argument,
                      ]
                    : [argument],
            );
            return { files: [last], command };
        }),
    );
}

export function readComposeDocuments(session: Session, planned: PlannedCheck): ComposeDocuments {
    const documents: ComposeDocuments = { declarations: [], contexts: new Map(), findings: [] };
    const groups = listComposeFiles(planned);
    for (const group of groups) {
        const declarations = [...group.before, group.last].flatMap(({ path }) => {
            const parsed = parseCheckedFile(path, () => parseComposeFile(path, readTrackedText(session.cache, path)));
            if ('error' in parsed) {
                documents.findings.push(parsed.error);
                return [];
            }
            return parsed.value;
        });
        documents.declarations.push(...declarations);
        const folder = posix.dirname(group.last.path);
        const buildContexts = listBuildContexts(declarations, folder);
        for (const [dockerfile, paths] of buildContexts)
            documents.contexts.set(dockerfile, [...(documents.contexts.get(dockerfile) ?? []), ...paths]);
    }
    return documents;
}

export const DOCKER_COMPOSE_CHECKS: Readonly<Record<string, CheckCode>> = {
    'docker/compose': { run: checkCompose },
};
