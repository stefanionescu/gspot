import type { Session } from '#cli/types/tools.ts';
import { GLOB_EXCLUSION } from '#cli/config/system.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import { isTable, findValueAt } from '#cli/system/tables.ts';
import { formatIgnoreCommand } from '#cli/settings/ignores.ts';
import { SETTINGS_FILE } from '#cli/config/repository/files.ts';
import type { CheckCode, CheckFinding } from '#cli/types/engine.ts';
import type { KeyPath, TomlSyntax } from '#cli/types/parsers/formats.ts';
import { findSettingLine, readSettingsSyntax } from '#cli/settings/toml/text.ts';
import { includeParentFolders, stripTrailingSlashes } from '#cli/system/paths.ts';
import { joinScopeSelector, visitWrittenPaths } from '#cli/settings/values/paths.ts';
import { buildRuleLookup } from '#cli/configurations/general/structure/checks/rule-lookup.ts';
import { listWrittenScopes, describeMissingScope, listUnselectedIgnores } from '#cli/settings/scopes.ts';
import type { PathVisitor, SettingLocation, UnselectedIgnore, WrittenScopeTable } from '#cli/types/settings.ts';

import {
    GSPOT_RULES,
    BRACKET_HELP,
    UNESCAPED_BRACKET,
    UNMATCHED_PATH_EXPLANATIONS,
} from '#cli/config/configurations/gspot.ts';

/**
Name the scope-relative form of a pattern that starts at the repository root, with the scope folder as written or in
the escaped form of a glob. The pattern qualifies only when it matches a tracked path from the root, so a pattern with a
plain typo keeps the short message.
*/
function formatScopeHelp(pattern: string, scopePath: string, repositoryPaths: readonly string[]): string {
    const fromRoot = pattern.replace(GLOB_EXCLUSION, '');
    const folder = [`${scopePath}/`, joinScopeSelector('', scopePath, 'glob')].find((prefix) =>
        fromRoot.startsWith(prefix),
    );
    if (scopePath === '' || folder === undefined) return '';
    const isMatched = buildPathMatcher([fromRoot]);
    if (!repositoryPaths.some((repositoryPath) => isMatched(repositoryPath))) return '';
    const written = pattern.replace(folder, '');
    return ` A path in a [[scope]] table is relative to that scope, so write ${JSON.stringify(written)}.`;
}

/**
A rule whose paths match only files of the rules above it owns no file. When each of those rules also owns a file that
the empty rule does not match, the finding advises moving the empty rule above them, which leaves each of them a file.
A rule whose paths match no file gets only the unmatched-path findings of its paths.
*/
function listEmptyRuleFindings(session: Session, syntax: TomlSyntax, trackedPaths: readonly string[]): CheckFinding[] {
    const lookup = buildRuleLookup(session.settings.import_rule);
    const owners = trackedPaths.map((path) => [path, lookup.findOwner(path)] as const);
    const owned = new Set(owners.map(([, owner]) => owner));
    return lookup.rules.flatMap((rule, index) => {
        if (owned.has(index)) return [];
        const isMatched = buildPathMatcher(rule.paths, { dot: false });
        const above = new Set(owners.filter(([path]) => isMatched(path)).map(([, owner]) => owner));
        const names = lookup.rules.filter((_rule, position) => above.has(position)).map(({ name }) => name);
        if (names.length === 0) return [];
        const kept = new Set(owners.filter(([path]) => !isMatched(path)).map(([, owner]) => owner));
        const advice = above.isSubsetOf(kept) ? `Move it above "${String(names[0])}", or delete it.` : 'Delete it.';
        const nameList = new Intl.ListFormat('en', { type: 'conjunction' }).format(names.map((name) => `"${name}"`));
        return [
            {
                file: SETTINGS_FILE,
                line: findSettingLine(syntax, ['import_rule', index]),
                rule: GSPOT_RULES.emptyImportRule,
                message: `The import rule "${rule.name}" owns no file: ${nameList} above it ${names.length === 1 ? 'owns' : 'own'} every file that its paths match. ${advice}`,
            },
        ];
    });
}

/**
List the glob, source, and file paths that a settings table writes, each with its role and its selector from the
repository root. An ignore of a check that no scope selects gets only its unselected-check finding, because gspot
unignore removes the whole record.
*/
function listPathSources(
    entry: Pick<WrittenScopeTable, 'table' | 'scopePath'>,
    unselected: readonly UnselectedIgnore[],
) {
    const sources: Array<{
        pattern: string;
        selector: string;
        location: SettingLocation;
        role: Parameters<PathVisitor>[2];
        isRule: boolean;
    }> = [];
    const visit: PathVisitor = (pattern, location, role) => {
        const selector = location.keyPath[0] === 'path' ? pattern : joinScopeSelector(pattern, entry.scopePath, role);
        const isUnselected =
            location.keyPath[0] === 'ignore' && unselected.some(({ index }) => index === location.keyPath[1]);
        if (role !== 'destination' && role !== 'build' && !isUnselected)
            sources.push({ pattern, selector, location, role, isRule: location.keyPath[0] === 'import_rule' });
        return pattern;
    };
    visitWrittenPaths(entry, visit);
    return sources;
}

/**
Name the setting that holds a path as the settings file writes it, in double brackets when it is an array of tables.
*/
function formatSettingKey({ table, keyPath }: Pick<WrittenScopeTable, 'table' | 'keyPath'>, names: string[]): string {
    const key = [...keyPath, ...names].join('.');
    const written = findValueAt(table.written, names);
    return Array.isArray(written) && written.some((element) => isTable(element)) ? `[[${key}]]` : key;
}

function checkUnmatchedPaths(session: Session): CheckFinding[] {
    const syntax = readSettingsSyntax(session.cache, session.settings.written);
    const unselected = listUnselectedIgnores(session.scopes, session.settings.ignore);
    const unselectedCheckFindings = unselected.map(({ index, check, configuration }) => {
        const line = findSettingLine(syntax, ['ignore', index]);
        const advice = `Run ${formatIgnoreCommand('unignore', { check })}, or gspot add ${configuration}.`;
        return {
            file: SETTINGS_FILE,
            line,
            rule: GSPOT_RULES.unselectedCheck,
            message:
                describeMissingScope(session.settings, check, configuration) ??
                `${check} under [[ignore]] belongs to ${configuration}, which no scope selects. ${advice}`,
        };
    });
    return [
        ...listUnmatchedPathSources(session).map(({ finding }) => finding),
        ...unselectedCheckFindings,
        ...listEmptyRuleFindings(
            session,
            syntax,
            session.repository.files.map(({ path }) => path),
        ),
    ];
}

export function listUnmatchedPathSources(session: Session): Array<{ keyPath: KeyPath; finding: CheckFinding }> {
    const trackedPaths = session.repository.files.map((file) => file.path);
    const repositoryPaths = [...includeParentFolders(trackedPaths)];
    const syntax = readSettingsSyntax(session.cache, session.settings.written);
    const unselected = listUnselectedIgnores(session.scopes, session.settings.ignore);
    return listWrittenScopes(session.settings).flatMap((entry) => {
        const { scopePath } = entry;
        const sources = listPathSources(entry, unselected);
        // An import rule owns files, not folders, and its paths skip names that start with a dot, as in its lookup.
        const isUnmatched = ({ selector, role, isRule }: (typeof sources)[number]): boolean => {
            if (role !== 'glob') return !repositoryPaths.includes(stripTrailingSlashes(selector));
            const isMatched = buildPathMatcher([selector.replace(GLOB_EXCLUSION, '')], { dot: !isRule });
            const paths = isRule ? trackedPaths : repositoryPaths;
            return paths.every((path) => !isMatched(path));
        };
        return sources
            .filter((source) => isUnmatched(source))
            .map(({ pattern, selector, role, isRule, location: { keyPath, names } }) => {
                const where = formatSettingKey(entry, names);
                const path = [...entry.keyPath, ...keyPath];
                return {
                    keyPath: path,
                    finding: {
                        file: SETTINGS_FILE,
                        line: findSettingLine(syntax, path),
                        rule: GSPOT_RULES.unmatchedPath,
                        message: `${selector} under ${where} matches no tracked file${isRule ? '' : ' or folder'}.${
                            keyPath[0] === 'path' ? '' : formatScopeHelp(pattern, scopePath, repositoryPaths)
                        }${role === 'glob' && UNESCAPED_BRACKET.test(pattern) ? BRACKET_HELP : ''}`,
                    },
                };
            });
    });
}

export const GSPOT_UNMATCHED_PATHS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'gspot/unmatched-paths': { check: checkUnmatchedPaths, explanations: UNMATCHED_PATH_EXPLANATIONS },
};
