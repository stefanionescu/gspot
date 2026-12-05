import { findText } from '#cli/system/files/reads.ts';
import { FOLDER_CONTENTS } from '#cli/config/system.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import type { IgnoreRecord } from '#cli/types/settings.ts';
import { isGspotPath } from '#cli/repository/files/ownership.ts';
import { isInFolder, extractParentFolder } from '#cli/system/paths.ts';
import { IGNORE_NEGATION_START } from '#cli/config/repository/files.ts';
import type { CarryoverInput, CarryoverSection } from '#cli/types/generation.ts';
import { convertToGlob, listIgnoreLines } from '#cli/repository/files/gitignore.ts';

import {
    IGNORE_FILES,
    IGNORE_FILE_NAME,
    CARRYOVER_ROW_START,
    IGNORE_REASON_START,
} from '#cli/config/generation/setup.ts';

function convertIgnoreFile(path: string, text: string, tracked: string[]): { paths: string[]; dropped: string[] } {
    const folder = extractParentFolder(path);
    const patterns = listIgnoreLines(text);
    const kept = patterns.filter((pattern) => !pattern.startsWith(IGNORE_NEGATION_START));
    const paths = kept.flatMap((pattern) => convertIgnorePattern(pattern, folder, tracked) ?? []);
    return {
        paths: [...new Set(paths)],
        dropped: patterns.filter((pattern) => pattern.startsWith(IGNORE_NEGATION_START)),
    };
}

/**
Convert an ignore pattern into the glob that init carries over: the glob of the pattern, or of the folder that the
pattern names, whichever matches a tracked file. A pattern that matches none gives nothing.
*/
export function convertIgnorePattern(pattern: string, folder: string, tracked: string[]): string | undefined {
    const inFolder = tracked.filter((path) => isInFolder(path, folder));
    const glob = convertToGlob(pattern, folder);
    return [glob, `${glob}${FOLDER_CONTENTS}`].find((selector) => {
        const isMatched = buildPathMatcher([selector]);
        return inFolder.some((path) => isMatched(path));
    });
}

/**
Build an `[[ignore]]` record that init carries from a replaced config, with the reason that names the config. gspot scan
prints the same record in the `gspot ignore` command that it offers.
*/
export function buildCarriedIgnore(path: string, record: Omit<IgnoreRecord, 'reason'>): IgnoreRecord {
    return { ...record, reason: `${IGNORE_REASON_START} ${path}.` };
}

export function readIgnoreFiles({ repository, tools, conflictingConfigs }: CarryoverInput): CarryoverSection {
    const tracked = repository.files.filter(({ path }) => !isGspotPath(path)).map(({ path }) => path);
    const owned = IGNORE_FILES.filter(({ tool }) => tools.has(tool)).flatMap(({ tool, check }) =>
        conflictingConfigs
            .filter((config) => config.tool === tool && IGNORE_FILE_NAME.test(config.path))
            .map(({ path }) => ({ path, tool, check, text: findText(repository.root, path) ?? '' })),
    );
    const converted = owned.map((each) => ({ ...each, ...convertIgnoreFile(each.path, each.text, tracked) }));
    return {
        tools: {},
        ignore: converted
            .filter(({ paths }) => paths.length > 0)
            .map(({ path, paths, check }) => buildCarriedIgnore(path, { check, paths })),
        rows: converted.map(({ path, tool, paths, dropped }) => ({
            ...CARRYOVER_ROW_START,
            path,
            tool,
            carried: paths,
            dropped,
        })),
    };
}
