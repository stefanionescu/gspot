import type { Session } from '#cli/types/tools.ts';
import { includeParentFolders } from '#cli/system/paths.ts';
import { findSettingLine } from '#cli/settings/toml/text.ts';
import { isTable, findValueAt } from '#cli/system/tables.ts';
import { readSettingsText } from '#cli/settings/toml/file.ts';
import { formatNameList } from '#cli/system/text/messages.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { formatIgnoreCommand } from '#cli/settings/ignores.ts';
import { SETTINGS_FILE } from '#cli/config/repository/files.ts';
import { listSettingsTables } from '#cli/settings/values/written.ts';
import type { CheckCode, CheckFinding } from '#cli/types/engine/run.ts';
import { formatUnselectedConfiguration } from '#cli/manifests/select.ts';
import type { PathVisitor, SettingLocation } from '#cli/types/settings.ts';
import { scopeSchema, settingsSchema } from '#cli/schemas/settings/file.ts';
import { buildPathMatcher, stripGlobExclusion } from '#cli/system/patterns.ts';
import { mapSettingPaths, joinScopeSelector } from '#cli/settings/values/paths.ts';
import { listWrittenSelections, listUnselectedIgnores } from '#cli/settings/scopes.ts';
import { buildRuleLookup } from '#cli/configurations/general/structure/checks/rule-lookup.ts';
import { UNMATCHED_PATH_EXPLANATIONS } from '#cli/configurations/general/gspot/explanations.ts';
import { quoteRuleNames } from '#cli/configurations/general/structure/checks/allowed-imports.ts';
import { GSPOT_RULES, BRACKET_HELP, UNESCAPED_BRACKET } from '#cli/config/configurations/gspot.ts';

/**
Name the scope-relative form of a pattern that starts at the repository root. The pattern qualifies only when it
matches a tracked path from the root, so a pattern with a plain typo keeps the short message.
*/
function formatScopeHelp(pattern: string, scopePath: string, repositoryPaths: readonly string[]): string {
    const fromRoot = stripGlobExclusion(pattern);
    if (scopePath === '' || !fromRoot.startsWith(`${scopePath}/`)) return '';
    const isMatched = buildPathMatcher([fromRoot]);
    if (!repositoryPaths.some((repositoryPath) => isMatched(repositoryPath))) return '';
    const written = pattern.replace(`${scopePath}/`, '');
    return ` A path in a [[scope]] table is relative to that scope, so write ${JSON.stringify(written)}.`;
}

/**
A rule whose paths match only files of the rules above it owns no file. When each of those rules also owns a file that
the empty rule does not match, the finding advises moving the empty rule above them, which leaves each of them a file.
A rule whose paths match no file gets only the unmatched-path findings of its paths.
*/
function listEmptyRuleFindings(session: Session, text: string, trackedPaths: readonly string[]): CheckFinding[] {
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
        return [
            {
                file: SETTINGS_FILE,
                line: findSettingLine(text, session.settings.written, ['import_rule', index]),
                rule: GSPOT_RULES.emptyImportRule,
                message: `The import rule "${rule.name}" owns no file: ${formatNameList(quoteRuleNames(names))} above it ${names.length === 1 ? 'owns' : 'own'} every file that its paths match. ${advice}`,
            },
        ];
    });
}

function checkUnmatchedPaths(session: Session, _planned: PlannedCheck): CheckFinding[] {
    const trackedPaths = session.repository.files.map((file) => file.path);
    const repositoryPaths = [...includeParentFolders(trackedPaths)];
    const { text } = readSettingsText(session.root);
    const unselected = listUnselectedIgnores(listWrittenSelections(session.settings), session.settings.ignore);
    const unmatchedPathFindings = listSettingsTables(session.settings).flatMap(({ table, scopePath, path }) => {
        const sources: Array<{ pattern: string; selector: string; location: SettingLocation; isRule: boolean }> = [];
        const visit: PathVisitor = (pattern, location, role) => {
            const selector = location.keys[0] === 'path' ? pattern : joinScopeSelector(pattern, scopePath);
            // An ignore of a check that no scope selects gets only its unselected-check finding, because gspot unignore
            // removes the whole record.
            const isUnselected =
                location.keys[0] === 'ignore' && unselected.some(({ index }) => index === location.keys[1]);
            if ((role === 'source' || role === 'file') && !isUnselected)
                sources.push({ pattern, selector, location, isRule: location.keys[0] === 'import_rule' });
            return pattern;
        };
        const settings = Object.entries(table.written).filter(([key]) => key !== 'scope');
        mapSettingPaths(scopePath === '' ? settingsSchema : scopeSchema, Object.fromEntries(settings), visit, {
            keys: [],
            names: [],
        });
        // An import rule owns files, not folders, and its paths skip names that start with a dot, as in its lookup.
        const isUnmatched = ({ selector, isRule }: (typeof sources)[number]): boolean => {
            const isMatched = buildPathMatcher([stripGlobExclusion(selector)], { dot: !isRule });
            const paths = isRule ? trackedPaths : repositoryPaths;
            return paths.every((path) => !isMatched(path));
        };
        return sources
            .filter((source) => isUnmatched(source))
            .map(({ pattern, selector, isRule, location: { keys, names } }) => {
                const key = [...path, ...names].join('.');
                const written = findValueAt(table.written, names);
                const where =
                    Array.isArray(written) && written.some((element) => isTable(element)) ? `[[${key}]]` : key;
                return {
                    file: SETTINGS_FILE,
                    line: findSettingLine(text, session.settings.written, [...path, ...keys]),
                    rule: GSPOT_RULES.unmatchedPath,
                    message: `${selector} under ${where} matches no tracked file${isRule ? '' : ' or folder'}.${
                        keys[0] === 'path' ? '' : formatScopeHelp(pattern, scopePath, repositoryPaths)
                    }${UNESCAPED_BRACKET.test(pattern) ? BRACKET_HELP : ''}`,
                };
            });
    });
    const unselectedCheckFindings = unselected.map(({ index, check, configuration }) => ({
        file: SETTINGS_FILE,
        line: findSettingLine(text, session.settings.written, ['ignore', index]),
        rule: GSPOT_RULES.unselectedCheck,
        message: formatUnselectedConfiguration(
            `${check} under [[ignore]]`,
            configuration,
            `Run ${formatIgnoreCommand('unignore', { check })}, or gspot add ${configuration}.`,
        ),
    }));
    return [
        ...unmatchedPathFindings,
        ...unselectedCheckFindings,
        ...listEmptyRuleFindings(session, text, trackedPaths),
    ];
}

export const GSPOT_UNMATCHED_PATHS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'gspot/unmatched-paths': { check: checkUnmatchedPaths, explanations: UNMATCHED_PATH_EXPLANATIONS },
};
