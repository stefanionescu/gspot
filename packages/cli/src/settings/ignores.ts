import { isDeepStrictEqual } from 'node:util';
import { sep, join, relative } from 'node:path';
import { GspotError } from '#cli/system/errors.ts';
import { findValueAt } from '#cli/system/tables.ts';
import { quoteArgument } from '#cli/system/text/messages.ts';
import type { Configuration } from '#cli/types/manifests.ts';
import { listUnselectedIgnores } from '#cli/settings/scopes.ts';
import { GLOB_EXCLUDE, GLOB_EXCLUSION } from '#cli/config/system.ts';
import { REASON_PLACEHOLDER, ESCAPED_GLOB_CHARACTERS } from '#cli/config/settings/file.ts';
import type { TomlTable, IgnoreRecord, IgnoreRemoval, IgnoreSelector, UnselectedIgnore } from '#cli/types/settings.ts';

function formatArgumentSelector(root: string, cwd: string, selector: string): string {
    const isNegative = GLOB_EXCLUSION.test(selector);
    const absolute = join(root, selector.replace(GLOB_EXCLUSION, ''));
    const nativePath = relative(cwd, absolute);
    const path = (sep === '/' ? nativePath : nativePath.split(sep).join('/')) || '.';
    return isNegative ? `${GLOB_EXCLUDE}${path}` : path;
}

function listSelectorArguments(record: IgnoreSelector, location: { root: string; cwd: string } | undefined): string[] {
    const paths = (record.paths ?? []).map((path) =>
        location === undefined ? path : formatArgumentSelector(location.root, location.cwd, path),
    );
    return [
        ...(record.check === undefined ? [] : [quoteArgument(record.check)]),
        ...(record.rule === undefined ? [] : ['--rule', quoteArgument(record.rule)]),
        ...paths.flatMap((path) => ['--paths', quoteArgument(path)]),
    ];
}

function selectStoredPaths(matching: Set<IgnoreRecord>, paths: readonly string[]): string[] {
    const stored = new Set([...matching].flatMap((record) => record.paths ?? []));
    return paths.map((path) => {
        const matches = [...stored].filter(
            (value) => value === path || value.replaceAll(ESCAPED_GLOB_CHARACTERS, '$1') === path,
        );
        if (matches.length > 1)
            throw new GspotError(
                'arguments',
                `--paths ${path} matches multiple saved selectors: ${matches.join(' and ')}. Use the escaped spelling to remove the literal first.`,
            );
        return matches[0] ?? path;
    });
}

/**
Format the `gspot ignore` or `gspot unignore` command of an ignore record, with each check ID, rule, and path quoted for
the shell. Given the folders of a command, each path is written relative to its current folder, where `--paths` reads it
from. A `gspot ignore` command ends with the reason of the record, or with a placeholder when the record has none.
*/
export function formatIgnoreCommand(
    verb: 'ignore' | 'unignore',
    record: IgnoreSelector & Partial<Pick<IgnoreRecord, 'reason'>>,
    location?: { root: string; cwd: string },
): string {
    let reasonArgument = REASON_PLACEHOLDER;
    if (record.reason !== undefined) reasonArgument = quoteArgument(record.reason);
    return [
        `gspot ${verb}`,
        ...listSelectorArguments(record, location),
        ...(verb === 'ignore' ? ['--reason', reasonArgument] : []),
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

export function removeRecordPaths(records: readonly unknown[], paths: readonly string[]): unknown[] {
    return records.flatMap((record) => {
        const written = findValueAt(record, ['paths']);
        if (typeof record !== 'object' || record === null || !Array.isArray(written)) return [record];
        const kept = written.filter((recordPath: string) => !paths.includes(recordPath));
        if (kept.length === written.length) return [record];
        return kept.length === 0 ? [] : [{ ...record, paths: kept }];
    });
}

export function removeIgnores(table: TomlTable, options: IgnoreSelector): IgnoreRemoval {
    const { check, rule, paths } = options;
    const ignores = (table['ignore'] as IgnoreRecord[] | undefined) ?? [];
    const matching = new Set(
        ignores.filter((ignore) => ignore.check === check && (rule === undefined || ignore.rule === rule)),
    );
    const selected = paths === undefined ? undefined : selectStoredPaths(matching, paths);
    const kept = ignores.flatMap((ignore) => {
        if (!matching.has(ignore)) return [ignore];
        if (selected === undefined) return [];
        return removeRecordPaths([ignore], selected) as IgnoreRecord[];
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
Delete the ignores whose check belongs to a configuration that no scope selects, and list them.
*/
export function removeUnselectedIgnores(
    table: TomlTable,
    scopes: ReadonlyArray<{ configurations: Configuration[] }>,
): UnselectedIgnore[] {
    const ignores = listUnselectedIgnores(scopes, (table['ignore'] as IgnoreRecord[] | undefined) ?? []);
    for (const { check } of ignores) removeIgnores(table, { check });
    return ignores;
}
