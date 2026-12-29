import { posix } from 'node:path';
import type { Session } from '#cli/types/tools.ts';
import { selectScope } from '#cli/repository/scopes.ts';
import { LEADING_DOT_SLASH } from '#cli/config/engine.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import { EDGE_SLASHES } from '#cli/config/parsers/formats.ts';
import { DOCKERIGNORE } from '#cli/config/repository/files.ts';
import { WHITESPACE_RUN, FOLDER_CONTENTS } from '#cli/config/system.ts';
import { readDockerInstructions } from '#cli/parsers/formats/dockerfile.ts';
import { listDockerignorePatterns } from '#cli/parsers/formats/dockerignore.ts';
import { decodeCachedText, readOptionalBytes } from '#cli/system/files/reads.ts';
import type { CheckCode, PlannedCheck, CheckFinding } from '#cli/types/engine.ts';
import type { DockerIgnoredSource } from '#cli/types/configurations/infrastructure.ts';
import type { DockerInstruction, DockerignorePattern } from '#cli/types/parsers/formats.ts';
import { readComposeDocuments } from '#cli/configurations/infrastructure/docker/checks/compose.ts';

import {
    DOCKER_RULES,
    COPY_FROM_FLAG,
    EXCLUDE_ALL_LINES,
    IGNORE_PATTERN_FORMS,
    DOCKERIGNORE_PATTERNS,
    DOCKERIGNORE_EXPLANATIONS,
} from '#cli/config/configurations/docker.ts';

function isPatternExcluded(pattern: string, lines: DockerignorePattern[]): boolean {
    let isExcluded = false;
    let isBroad = false;
    for (const { negated, glob } of lines) {
        if (EXCLUDE_ALL_LINES.has(glob)) {
            isExcluded = !negated;
            isBroad = !negated;
        } else if (IGNORE_PATTERN_FORMS.some(([prefix, suffix]) => glob === `${prefix}${pattern}${suffix}`)) {
            isExcluded = !negated;
            isBroad = false;
        } else if (negated && isBroad && pattern.startsWith('**/')) isExcluded = false;
    }
    return isExcluded;
}

function isIgnoredPath(path: string, ignored: DockerignorePattern[]): boolean {
    let isIgnored = false;
    for (const { negated, glob } of ignored) if (buildPathMatcher([glob])(path)) isIgnored = !negated;
    return isIgnored;
}

function listMissingPatterns(required: string[], ignored: DockerignorePattern[]): string[] {
    const lines = ignored.map(({ negated, glob }) => ({
        negated,
        glob: glob.endsWith(FOLDER_CONTENTS) ? glob.slice(0, -FOLDER_CONTENTS.length) : glob,
    }));
    const patterns = required.map((pattern) =>
        pattern.endsWith(FOLDER_CONTENTS) ? pattern.slice(0, -FOLDER_CONTENTS.length) : pattern,
    );
    const absent = new Set(patterns.filter((pattern) => !isPatternExcluded(pattern, lines)));
    return required.filter((_, index) => absent.has(patterns[index] ?? ''));
}

function listIgnoredSources(instructions: DockerInstruction[], ignored: DockerignorePattern[]): DockerIgnoredSource[] {
    return instructions
        .filter(({ name, text }) => name === 'COPY' && !text.includes(COPY_FROM_FLAG))
        .flatMap(({ text, line }) =>
            text
                .split(WHITESPACE_RUN)
                .filter((word) => !word.startsWith('--'))
                .slice(0, -1)
                .map((source) => source.replace(LEADING_DOT_SLASH, '').replaceAll(EDGE_SLASHES, ''))
                .filter((source) => source !== '.' && source !== '' && isIgnoredPath(source, ignored))
                .map((source) => ({ line, source })),
        );
}

/**
Find the first of `paths` that holds a file, with its text.
*/
function findIgnoreFile(session: Session, paths: string[]): { path: string; text: string } | undefined {
    for (const path of paths) {
        const bytes = readOptionalBytes(session.cache, path, path);
        const text = bytes === undefined ? undefined : decodeCachedText(session.cache, bytes, path);
        if (text !== undefined) return { path, text };
    }
    return undefined;
}

function checkDockerignore(session: Session, planned: PlannedCheck): CheckFinding[] {
    const { contexts, findings } = readComposeDocuments(session, planned);
    return [
        ...findings,
        ...planned.files
            .filter((file) => file.tags.includes('dockerfile'))
            .flatMap(({ path: dockerfile }): CheckFinding[] => {
                const scope = selectScope(dockerfile, session.scopes);
                const required = [
                    ...DOCKERIGNORE_PATTERNS,
                    ...scope.configurations.flatMap((configuration) => configuration.ignored_paths),
                ];
                const paths = [
                    ...new Set([
                        `${dockerfile}${DOCKERIGNORE}`,
                        ...(contexts.get(dockerfile) ?? []),
                        posix.join(posix.dirname(dockerfile), DOCKERIGNORE),
                    ]),
                ];
                const ignore = findIgnoreFile(session, paths);
                if (ignore === undefined) {
                    const pathChoices = new Intl.ListFormat('en', { type: 'disjunction' }).format(paths);
                    return [
                        {
                            file: dockerfile,
                            line: 1,
                            rule: DOCKER_RULES.missingFile,
                            message: `Add an ignore file at ${pathChoices} that lists ${required.join(', ')}.`,
                        },
                    ];
                }
                const ignored = listDockerignorePatterns(ignore.text);
                const missing = listMissingPatterns(required, ignored);
                return [
                    ...(missing.length === 0
                        ? []
                        : [
                              {
                                  file: ignore.path,
                                  line: 1,
                                  rule: DOCKER_RULES.missingEntry,
                                  message: `Add these entries to ${ignore.path}: ${missing.join(', ')}.`,
                              },
                          ]),
                    ...listIgnoredSources(readDockerInstructions(session.cache, dockerfile), ignored).map(
                        ({ line, source }) => ({
                            file: dockerfile,
                            line,
                            rule: DOCKER_RULES.ignoredSource,
                            message: `${ignore.path} excludes ${source}, so this COPY finds nothing.`,
                        }),
                    ),
                ];
            }),
    ];
}

export const DOCKER_DOCKERIGNORE_CHECKS: Readonly<Record<string, CheckCode>> = {
    'docker/dockerignore': { check: checkDockerignore, explanations: DOCKERIGNORE_EXPLANATIONS },
};
