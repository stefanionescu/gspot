import { join, relative } from 'node:path';
import { GLOB_EXCLUDE } from '#cli/config/system.ts';
import { convertToPosixPath } from '#cli/system/paths.ts';
import type { IgnoreRecord } from '#cli/types/settings.ts';
import { quoteArgument } from '#cli/system/text/quoting.ts';
import { REASON_PLACEHOLDER } from '#cli/config/settings/file.ts';
import { isGlobExclusion, stripGlobExclusion } from '#cli/system/patterns.ts';

function formatArgumentSelector(root: string, cwd: string, selector: string): string {
    const isNegative = isGlobExclusion(selector);
    const absolute = join(root, stripGlobExclusion(selector));
    const path = convertToPosixPath(relative(cwd, absolute)) || '.';
    return isNegative ? `${GLOB_EXCLUDE}${path}` : path;
}

/**
Format the `gspot ignore` or `gspot unignore` command of an ignore record, with each check ID, rule, and path quoted for
the shell. Given the folders of a command, each path is written relative to its current folder, where `--paths` reads it
from. A `gspot ignore` command ends with a placeholder reason.
*/
export function formatIgnoreCommand(
    verb: 'ignore' | 'unignore',
    record: Pick<IgnoreRecord, 'check' | 'rule' | 'paths'>,
    location?: { root: string; cwd: string },
): string {
    const paths = (record.paths ?? []).map((path) =>
        location === undefined ? path : formatArgumentSelector(location.root, location.cwd, path),
    );
    return [
        `gspot ${verb}`,
        ...(record.check === undefined ? [] : [quoteArgument(record.check)]),
        ...(record.rule === undefined ? [] : ['--rule', quoteArgument(record.rule)]),
        ...paths.flatMap((path) => ['--paths', quoteArgument(path)]),
        ...(verb === 'ignore' ? ['--reason', REASON_PLACEHOLDER] : []),
    ].join(' ');
}
