import { join, relative } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { isTable } from '#cli/system/tables.ts';
import { GLOB_EXCLUDE } from '#cli/config/system.ts';
import { convertToPosixPath } from '#cli/system/paths.ts';
import { quoteArgument } from '#cli/system/text/quoting.ts';
import type { Configuration } from '#cli/types/manifests.ts';
import { listUnselectedIgnores } from '#cli/settings/scopes.ts';
import { isGlobExclusion, stripGlobExclusion } from '#cli/system/patterns.ts';
import { REASON_PLACEHOLDER, ESCAPED_GLOB_CHARACTERS } from '#cli/config/settings/file.ts';
import type { TomlTable, IgnoreRecord, IgnoreRemoval, UnselectedIgnore } from '#cli/types/settings.ts';

function formatArgumentSelector(root: string, cwd: string, selector: string): string {
    const isNegative = isGlobExclusion(selector);
    const absolute = join(root, stripGlobExclusion(selector));
    const path = convertToPosixPath(relative(cwd, absolute)) || '.';
    return isNegative ? `${GLOB_EXCLUDE}${path}` : path;
}

/**
Format the `gspot ignore` or `gspot unignore` command of an ignore record, with each check ID, rule, and path quoted for
the shell. Given the folders of a command, each path is written relative to its current folder, where `--paths` reads it
from. A `gspot ignore` command ends with the reason of the record, or with a placeholder when the record has none.
*/
export function formatIgnoreCommand(
    verb: 'ignore' | 'unignore',
    record: Pick<IgnoreRecord, 'check' | 'rule' | 'paths'> & Partial<Pick<IgnoreRecord, 'reason'>>,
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
        ...(verb === 'ignore'
            ? ['--reason', record.reason === undefined ? REASON_PLACEHOLDER : quoteArgument(record.reason)]
            : []),
    ].join(' ');
}

/**
Add an ignore to the `[[ignore]]` list of the table, or merge its paths into the record with the same check, rule, and
reason. When either record has no paths, the merged record has none.
*/
export function mergeIgnore(table: TomlTable, ignore: TomlTable): void {
    const ignores = (table['ignore'] as TomlTable[] | undefined) ?? [];
    table['ignore'] = ignores;
    const { paths: writtenPaths, ...identity } = ignore;
    const matching = ignores.find(({ paths: _previousPaths, ...previous }) => isDeepStrictEqual(previous, identity));
    if (matching === undefined) {
        ignores.push({ ...ignore });
        return;
    }
    const previous: unknown = matching['paths'];
    if (Array.isArray(writtenPaths) && Array.isArray(previous)) {
        const paths: readonly unknown[] = writtenPaths;
        const previousPaths: readonly unknown[] = previous;
        matching['paths'] = [...new Set([...previousPaths, ...paths])];
    } else delete matching['paths'];
}

export function removeRecordPaths(
    records: readonly unknown[],
    paths: readonly string[],
    isMatch: (recordPath: string, path: string) => boolean,
): unknown[] {
    return records.flatMap((record) => {
        if (!isTable(record) || !Array.isArray(record['paths'])) return [record];
        const written = record['paths'] as string[];
        const kept = written.filter((recordPath) => paths.every((path) => !isMatch(recordPath, path)));
        if (kept.length === written.length) return [record];
        return kept.length === 0 ? [] : [{ ...record, paths: kept }];
    });
}

export function removeIgnores(
    table: TomlTable,
    options: Pick<IgnoreRecord, 'check' | 'rule' | 'paths'>,
): IgnoreRemoval {
    const { check, rule, paths } = options;
    const ignores = (table['ignore'] as IgnoreRecord[] | undefined) ?? [];
    const matching = new Set(
        ignores.filter((ignore) => ignore.check === check && (rule === undefined || ignore.rule === rule)),
    );
    const kept = ignores.flatMap((ignore) => {
        if (!matching.has(ignore)) return [ignore];
        if (paths === undefined) return [];
        return removeRecordPaths(
            [ignore],
            paths,
            (recordPath, path) =>
                recordPath.replaceAll(ESCAPED_GLOB_CHARACTERS, '$1') === path.replaceAll(ESCAPED_GLOB_CHARACTERS, '$1'),
        ) as IgnoreRecord[];
    });
    const changed = kept.filter((ignore) => !ignores.includes(ignore));
    const narrowed = ignores.filter((ignore) => matching.has(ignore) && !kept.includes(ignore));
    const everyPath = [...matching].filter((ignore) => ignore.paths === undefined);
    if (kept.length === 0) delete table['ignore'];
    else table['ignore'] = kept;
    return {
        deleted: ignores.length - kept.length,
        changedIgnores: changed.length,
        removedPaths:
            narrowed.flatMap((ignore) => ignore.paths ?? []).length -
            changed.flatMap((ignore) => ignore.paths ?? []).length,
        everywhere: paths === undefined ? [] : everyPath,
    };
}

/**
Delete the ignores whose check belongs to a configuration that no scope selects, and list them. Each record deletes every
ignore of its check, so a later record of the same check finds nothing left.
*/
export function removeUnselectedIgnores(
    table: TomlTable,
    scopes: ReadonlyArray<{ configurations: Configuration[] }>,
): UnselectedIgnore[] {
    const ignores = listUnselectedIgnores(scopes, (table['ignore'] as IgnoreRecord[] | undefined) ?? []);
    for (const { check } of ignores) removeIgnores(table, { check });
    return ignores;
}
