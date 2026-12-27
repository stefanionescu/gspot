import { isUtf8 } from 'node:buffer';
import { isInFolder } from '#cli/system/paths.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import { readOptionalBytes } from '#cli/system/files/reads.ts';
import { GSPOT_FOLDER, FOLDER_CONTENTS } from '#cli/config/system.ts';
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
    const slash = path.lastIndexOf('/');
    const folder = slash === -1 ? '' : path.slice(0, slash);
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

export function readIgnoreFiles({ repository, tools, conflictingConfigs }: CarryoverInput): CarryoverSection {
    const tracked = repository.files
        .filter(({ path }) => path !== GSPOT_FOLDER && !path.startsWith(`${GSPOT_FOLDER}/`))
        .map(({ path }) => path);
    const owned = IGNORE_FILES.filter(({ tool }) => tools.has(tool)).flatMap(({ tool, check }) =>
        conflictingConfigs
            .filter((config) => config.tool === tool && IGNORE_FILE_NAME.test(config.path))
            .map(({ path }) => {
                const bytes = readOptionalBytes(repository.root, path, path);
                return {
                    path,
                    tool,
                    check,
                    text: bytes !== undefined && isUtf8(bytes) ? bytes.toString('utf8') : '',
                };
            }),
    );
    const converted = owned.map((each) => ({ ...each, ...convertIgnoreFile(each.path, each.text, tracked) }));
    return {
        tools: {},
        ignore: converted
            .filter(({ paths }) => paths.length > 0)
            .map(({ path, paths, check }) => ({ check, paths, reason: `${IGNORE_REASON_START} ${path}.` })),
        rows: converted.map(({ path, tool, paths, dropped }) => ({
            ...CARRYOVER_ROW_START,
            path,
            tool,
            carried: paths,
            dropped,
        })),
    };
}
