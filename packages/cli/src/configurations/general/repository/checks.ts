import { isUtf8 } from 'node:buffer';
import { remember } from '#cli/system/cache.ts';
import { getTable } from '#cli/settings/tables.ts';
import type { Session } from '#cli/types/tools.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import { lstatSync, readlinkSync, realpathSync } from 'node:fs';
import { readBytes, UTF8_FILES } from '#cli/system/files/reads.ts';
import { join, posix, dirname, resolve, isAbsolute } from 'node:path';
import { findLocalPath, readUnlessMissing } from '#cli/system/paths.ts';
import { selectScope, selectScopePath } from '#cli/repository/scopes.ts';
import { listConflictMarkerLines } from '#cli/repository/files/conflicts.ts';
import type { CheckCode, CheckFinding, CheckSession, PlannedCheck } from '#cli/types/engine.ts';
import { MISSING_PATH_CODES, BYTES_PER_KILOBYTE, FILE_ENCODING_MESSAGE } from '#cli/config/system.ts';
import { TEXT_TAG, LFS_FILTER, SYMLINK_TAG, SYMLINK_MODE, FILTER_ATTRIBUTE } from '#cli/config/repository/files.ts';

import {
    REPOSITORY_RULES,
    OUTWARD_LINK_HELP,
    ABSOLUTE_LINK_HELP,
    ENCODING_EXPLANATIONS,
    LOCAL_FILE_EXPLANATIONS,
} from '#cli/config/configurations/general.ts';

/**
Resolve the target of a link to its real path. A target that is missing or that links in a loop keeps the path that the
link names, which still tells whether the link leaves the repository.
*/
function findLinkTarget(source: string, link: string): string {
    const target = resolve(dirname(source), link);
    try {
        return realpathSync(target);
    } catch (error) {
        if (
            [...MISSING_PATH_CODES, 'ELOOP'].some(
                (code) => error instanceof Error && 'code' in error && error.code === code,
            )
        )
            return target;
        throw error;
    }
}

function listLinkFindings(root: string, path: string): CheckFinding[] {
    const source = join(root, path);
    if (readUnlessMissing(() => lstatSync(source))?.isSymbolicLink() !== true) return [];
    const link = readlinkSync(source);
    if (isAbsolute(link))
        return [
            {
                file: path,
                line: 1,
                rule: REPOSITORY_RULES.absoluteLink,
                message: `${path} uses an absolute link target.`,
                help: ABSOLUTE_LINK_HELP,
            },
        ];
    return findLocalPath(root, findLinkTarget(source, link)) === undefined
        ? [
              {
                  file: path,
                  line: 1,
                  rule: REPOSITORY_RULES.outwardLink,
                  message: `${path} links outside the repository.`,
                  help: OUTWARD_LINK_HELP,
              },
          ]
        : [];
}

function listInvalidLinkFindings(session: Session, narrowedLinks: string[] | undefined): CheckFinding[] {
    return session.repository.index
        .filter((file) => file.mode === SYMLINK_MODE && (narrowedLinks?.includes(file.path) ?? true))
        .flatMap(({ path }) => listLinkFindings(session.root, path));
}

function checkLargeFiles(session: Session, planned: PlannedCheck): CheckFinding[] {
    return planned.files.flatMap((file) => {
        const maxBytes =
            getTable(selectScope(file.path, session.scopes).settings, 'repository').max_file_kilobytes *
            BYTES_PER_KILOBYTE;
        if (file.size <= maxBytes || session.repository.attributes.get(file.path)?.[FILTER_ATTRIBUTE] === LFS_FILTER)
            return [];
        return [
            {
                file: file.path,
                line: 1,
                rule: REPOSITORY_RULES.size,
                message: `${String(Math.round(file.size / BYTES_PER_KILOBYTE))} kB is over the ${String(maxBytes / BYTES_PER_KILOBYTE)} kB limit; mark it as generated or vendored in .gitattributes, move it to LFS, or ignore this finding with a reason.`,
            },
        ];
    });
}

/**
Reports indexed files that the scope configurations mark as untracked, and the links that leave the repository. A
commit or a push reports only its staged or pushed links.
*/
function checkLocalFiles(session: CheckSession, planned: PlannedCheck): CheckFinding[] {
    const matchers = new Map(
        session.scopes.map(({ path: scopePath, configurations, settings }): [string, (path: string) => boolean] => {
            const isIgnored = buildPathMatcher(configurations.flatMap((configuration) => configuration.ignored_paths));
            const examples = new Set(getTable(settings, 'secrets').environment_examples);
            return [
                scopePath,
                (path) => {
                    const slash = path.lastIndexOf('/');
                    const parent = slash === -1 ? '' : path.slice(0, slash);
                    return (
                        isIgnored(path) &&
                        (!examples.has(posix.basename(path)) || isIgnored(parent === '' ? parent : `${parent}/`))
                    );
                },
            ];
        }),
    );
    const narrowed = session.selection?.paths;
    const tracked = [...new Set(session.repository.index.map(({ path }) => path))]
        .filter((path) => {
            if (narrowed?.includes(path) === false) return false;
            const scopePath = selectScopePath(path, session.scopes);
            return matchers.get(scopePath)?.(posix.relative(scopePath, path)) === true;
        })
        .map((path) => ({
            file: path,
            line: 1,
            rule: REPOSITORY_RULES.trackedFile,
            message: `${path} is tracked; its selected configuration declares it untracked. Remove it from the Git index and add it to .gitignore.`,
        }));
    const links = listInvalidLinkFindings(session, planned.narrowedLinks);
    return [...tracked, ...links];
}

function checkEncoding(session: Session, planned: PlannedCheck): CheckFinding[] {
    const unreadable = session.repository.unreadablePaths.map((path) => ({
        file: path,
        line: 1,
        rule: REPOSITORY_RULES.pathEncoding,
        message: `${path} is not a UTF-8 path. Rename the file using UTF-8.`,
    }));
    return [
        ...unreadable,
        ...planned.files
            .filter(
                (file) =>
                    file.tags.includes(TEXT_TAG) &&
                    !file.tags.includes(SYMLINK_TAG) &&
                    file.size <=
                        getTable(selectScope(file.path, session.scopes).settings, 'repository').max_file_kilobytes *
                            BYTES_PER_KILOBYTE &&
                    !remember(session.cache, UTF8_FILES, file.path, () => isUtf8(readBytes(session.cache, file.path))),
            )
            .map((file) => ({
                file: file.path,
                line: 1,
                rule: REPOSITORY_RULES.encoding,
                message: FILE_ENCODING_MESSAGE.replace('{path}', () => file.path),
            })),
    ];
}

function checkConflictMarkers(session: Session, planned: PlannedCheck): CheckFinding[] {
    return planned.files
        .filter((file) => file.tags.includes(TEXT_TAG) && !file.tags.includes(SYMLINK_TAG))
        .flatMap((file) =>
            listConflictMarkerLines(readBytes(session.cache, file.path).toString('utf8')).map((line) => ({
                file: file.path,
                line,
                rule: REPOSITORY_RULES.conflictMarker,
                message: 'This line is a merge-conflict marker. Resolve the conflict.',
            })),
        );
}

export const REPOSITORY_CHECKS: Readonly<Record<string, CheckCode>> = {
    'repository/conflict-markers': { check: checkConflictMarkers },
    'repository/encoding': { check: checkEncoding, explanations: ENCODING_EXPLANATIONS },
    'repository/large-files': { check: checkLargeFiles },
    'repository/local-files': { check: checkLocalFiles, explanations: LOCAL_FILE_EXPLANATIONS },
};
