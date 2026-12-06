import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import type { Session } from '#cli/types/tools.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { listRuleFiles } from '#cli/manifests/read.ts';
import { fromMarkdown } from 'mdast-util-from-markdown';
import type { Level, Scope } from '#cli/types/settings.ts';
import { selectScopePath } from '#cli/repository/scopes.ts';
import { stripTrailingSlashes } from '#cli/system/paths.ts';
import { packageFolder } from '#cli/system/package/assets.ts';
import { ROOT_SCOPE_MARK } from '#cli/config/repository/setup.ts';
import { getMarkdownRange } from '#cli/parsers/formats/markdown.ts';
import { listSelectedConfigurations } from '#cli/settings/scopes.ts';
import { SETTING_PLACEHOLDER } from '#cli/config/repository/files.ts';
import type { RuleFile, RuleFileSection } from '#cli/types/generation.ts';
import { detectConditions } from '#cli/repository/detection/configurations.ts';
import { BLANK_LINE, ALL_LEVEL_MARKER } from '#cli/config/generation/builders.ts';
import { findNearestPackageJson } from '#cli/repository/projects/dependencies.ts';

function buildLevelCut(
    text: string,
    section: Pick<RuleFileSection, 'start' | 'end'>,
    marker: NonNullable<RuleFileSection['marker']>,
    level: Level,
): Pick<RuleFileSection, 'start' | 'end'> {
    if (level !== 'all') return section;
    const isBlankAround = text.startsWith(BLANK_LINE, marker.end) && text.endsWith(BLANK_LINE, marker.start);
    return { start: marker.start, end: marker.end + (isBlankAround ? BLANK_LINE.length : 1) };
}

/**
Cut the sections of a rule file that only level all keeps, or only their markers at level all. A cut that leaves no
heading below the title gives no text, so that the rule file stays out.
*/
function buildLevelRuleText(text: string, level: Level): string | undefined {
    let through = 0;
    const output: string[] = [];
    const keptDepths: number[] = [];
    for (const { start, end, depth, marker } of parseHeadingSections(text)) {
        if (start < through) continue;
        if (marker === undefined || level === 'all') keptDepths.push(depth);
        if (marker === undefined) continue;
        const cut = buildLevelCut(text, { start, end }, marker, level);
        output.push(text.slice(through, cut.start));
        through = cut.end;
    }
    output.push(text.slice(through));
    const content = `${output.join('').trimEnd()}\n`;
    return content === text || keptDepths.some((depth) => depth > 1) ? content : undefined;
}

function parseHeadingSections(text: string): RuleFileSection[] {
    const nodes = fromMarkdown(text).children;
    const headings: Array<Omit<RuleFileSection, 'end'>> = [];
    for (const [index, node] of nodes.entries()) {
        if (node.type !== 'heading') continue;
        const { start } = getMarkdownRange(node);
        const next = nodes[index + 1];
        const marker =
            next?.type === 'html' && next.value.trim() === ALL_LEVEL_MARKER ? getMarkdownRange(next) : undefined;
        headings.push({ start, depth: node.depth, marker });
    }
    return headings.map((heading, index) => ({
        ...heading,
        end: headings.slice(index + 1).find((next) => next.depth <= heading.depth)?.start ?? text.length,
    }));
}

/**
List the rule files that the configurations of a scope ship and whose condition the scope meets, through its own files
or the nearest package.json above it, which the generators also read. A file of a nested scope belongs to that scope
alone.
*/
function listScopeRuleFiles(scope: Scope, session: Pick<Session, 'scopes' | 'repository'>): Set<string> {
    const { repository, scopes } = session;
    const conditions = scope.configurations.flatMap((configuration) => Object.values(configuration.rules));
    const ownDependencyFiles = repository.dependencyFiles.filter(
        (file) => selectScopePath(file.path, scopes) === scope.path,
    );
    const nearest = findNearestPackageJson(repository.dependencyFiles, scope.path);
    const matched = detectConditions(
        conditions,
        repository.files.filter((file) => selectScopePath(file.path, scopes) === scope.path),
        nearest === undefined || ownDependencyFiles.includes(nearest)
            ? ownDependencyFiles
            : [...ownDependencyFiles, nearest],
    );
    return new Set(
        scope.configurations.flatMap((configuration) =>
            listRuleFiles(configuration)
                .filter((file) => {
                    const condition = configuration.rules[file.path];
                    return condition === undefined || matched.has(condition);
                })
                .map((file) => file.path),
        ),
    );
}

/**
Fill each setting placeholder of a rule file with the value that the checks of the scope read. A placeholder without a
string or number value is a defect of the shipped rule, so it throws.
*/
function fillRuleSettings(text: string, path: string, scope: Scope): string {
    return text.replaceAll(SETTING_PLACEHOLDER, (_token, name: string) => {
        const value = scope.settings.valuesByKey[name];
        if (typeof value !== 'string' && typeof value !== 'number') {
            const scopeName = scope.path === '' ? ROOT_SCOPE_MARK : scope.path;
            throw new TypeError(
                `In scope ${scopeName}, the rule file ${path} names {setting:${name}}, which has no value.`,
            );
        }
        return String(value);
    });
}

export function readRuleFiles(session: Pick<Session, 'settings' | 'scopes' | 'repository'>): RuleFile[] {
    const { rule_files: ruleFiles, level } = session.settings;
    if (!ruleFiles.enabled) return [];
    const scopeRules = session.scopes.map((scope) => ({ scope, rules: listScopeRuleFiles(scope, session) }));
    const selected: RuleFile[] = [];
    const shipped = listSelectedConfigurations(session.scopes)
        .flatMap((configuration) => listRuleFiles(configuration))
        .filter(({ path }) =>
            ruleFiles.exclude.every((excluded) => {
                const folder = stripTrailingSlashes(excluded);
                const rulePath = `${GSPOT_PATHS.rules}/${path}`;
                return folder !== '' && rulePath !== folder && !rulePath.startsWith(`${folder}/`);
            }),
        );
    for (const { source, path } of shipped) {
        const scopes = scopeRules.filter(({ rules }) => rules.has(path)).map(({ scope }) => scope);
        const [owner] = scopes;
        if (owner === undefined) continue;
        const content = buildLevelRuleText(readFileSync(join(packageFolder, source), 'utf8'), level);
        if (content === undefined) continue;
        selected.push({
            path,
            target: `${GSPOT_PATHS.rules}/${path}`,
            content: fillRuleSettings(content, path, owner),
            scopes: scopes.map((scope) => scope.path),
        });
    }
    return selected;
}
