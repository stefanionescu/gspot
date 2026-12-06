import { join, posix } from 'node:path';
import type { Node } from 'web-tree-sitter';
import type { Session } from '#cli/types/tools.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import { parseSource } from '#cli/parsers/code/grammars.ts';
import type { ComponentBlock } from '#cli/types/parsers.ts';
import { TSCONFIG_FILE } from '#cli/config/parsers/projects.ts';
import { readTsconfig } from '#cli/parsers/projects/tsconfig.ts';
import { WHITESPACE_RUN, REGEXP_SYNTAX_CHARACTERS } from '#cli/config/system.ts';
import { decodeCachedText, readOptionalBytes } from '#cli/system/files/reads.ts';
import type { CheckCode, PlannedCheck, CheckFinding } from '#cli/types/engine.ts';
import { readScopeAliases } from '#cli/configurations/language/javascript/aliases.ts';
import { getStringLiteral, listJavascriptSources } from '#cli/parsers/code/javascript.ts';
import type { AssetSource, AssetGlobImport } from '#cli/types/configurations/framework.ts';
import { SYMLINK_MODE, FILENAME_TAGS, GIT_FILE_MODES } from '#cli/config/repository/files.ts';

import {
    ASSET_FOLDER,
    ASSET_GLOB_CALL,
    TEXT_EXTENSIONS,
    UNUSED_ASSET_RULE,
    CONVENTIONAL_ASSETS,
    ALIAS_WILDCARD_SIDES,
    UNUSED_ASSET_MESSAGE,
    ASSET_REFERENCE_PREFIX,
    ASSET_REFERENCE_SUFFIX,
    UNUSED_ASSET_EXPLANATIONS,
} from '#cli/config/configurations/site.ts';

function getGlobPatterns(node: Node): string[] | undefined {
    const argument = node.childForFieldName('arguments')?.namedChild(0);
    if (argument?.type !== 'array') {
        const pattern = getStringLiteral(argument);
        return pattern === undefined ? undefined : [pattern];
    }
    const patterns = argument.namedChildren.map((element) => getStringLiteral(element));
    return patterns.includes(undefined) ? undefined : (patterns as string[]);
}

async function readGlobImports(source: ComponentBlock, session: Session): Promise<AssetGlobImport[]> {
    using tree = await parseSource(source.grammar, source.source, session);
    return tree.rootNode.descendantsOfType('call_expression').flatMap((node) => {
        const name = node.childForFieldName('function')?.text.replaceAll(WHITESPACE_RUN, '');
        const patterns = name === ASSET_GLOB_CALL ? getGlobPatterns(node) : undefined;
        return patterns === undefined ? [] : [{ patterns, text: node.text }];
    });
}

function listAliasSpecifiers(path: string, aliases: Record<string, string>): string[] {
    return Object.entries(aliases).flatMap(([pattern, target]) => {
        const [start = '', end] = target.split('*', ALIAS_WILDCARD_SIDES);
        if (end === undefined) return target === path ? [pattern] : [];
        const isMatch = path.length >= start.length + end.length && path.startsWith(start) && path.endsWith(end);
        return isMatch ? [pattern.replace('*', () => path.slice(start.length, path.length - end.length))] : [];
    });
}

function buildAssetPattern(pattern: string, importer: string, scopePath: string): string {
    // Vite reads every leading ! of an import.meta.glob pattern as a negation, !( included.
    const isNegative = pattern.startsWith('!');
    const bare = isNegative ? pattern.slice(1) : pattern;
    let target: string;
    if (bare.startsWith('/')) target = posix.join(scopePath, bare.slice(1));
    else {
        const slash = importer.lastIndexOf('/');
        target = posix.join(slash === -1 ? '' : importer.slice(0, slash), bare);
    }
    return isNegative ? `!${target}` : target;
}

async function readAssetSource(path: string, text: string, session: Session, scopePath: string): Promise<AssetSource> {
    const matchers: Array<(path: string) => boolean> = [];
    let references = text;
    const sources = text.includes(ASSET_GLOB_CALL) ? await listJavascriptSources(path, text) : [];
    for (const source of sources) {
        const imports = await readGlobImports(source, session);
        for (const imported of imports) {
            matchers.push(
                buildPathMatcher(imported.patterns.map((pattern) => buildAssetPattern(pattern, path, scopePath))),
            );
            references = references.replaceAll(imported.text, '');
        }
    }

    return { path, text: references, matches: (file) => matchers.some((match) => match(file)) };
}

async function checkSiteUnusedAssets(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const local = new Set(planned.files.map((file) => file.path));
    const paths = new Set([
        ...local,
        ...session.repository.index
            .filter(
                (indexFile) =>
                    indexFile.stage === 0 &&
                    indexFile.mode !== SYMLINK_MODE &&
                    Object.hasOwn(GIT_FILE_MODES, indexFile.mode),
            )
            .map((indexFile) => indexFile.path),
    ]);
    // readScopeAliases skips a tsconfig that fails to load. Without its paths, the assets that they name count as
    // unused, so the strict read stops the check first.
    readTsconfig(session.root, join(session.root, planned.scope.path, TSCONFIG_FILE), session.cache);
    const aliases = readScopeAliases(session.root, planned.scope.path, session.cache);
    const texts: AssetSource[] = [];
    for (const path of paths) {
        if (!TEXT_EXTENSIONS.has(posix.extname(path))) continue;
        const bytes = readOptionalBytes(session.cache, path, path);
        const text = bytes === undefined ? undefined : decodeCachedText(session.cache, bytes, path);
        if (text !== undefined) texts.push(await readAssetSource(path, text, session, planned.scope.path));
    }
    return planned.files
        .filter(
            (file) =>
                ASSET_FOLDER.test(file.path) &&
                !FILENAME_TAGS.has(posix.basename(file.path)) &&
                !TEXT_EXTENSIONS.has(posix.extname(file.path)) &&
                !CONVENTIONAL_ASSETS.test(file.path),
        )
        .filter((file) => {
            const folder = ASSET_FOLDER.exec(file.path) as RegExpExecArray;
            const belowAssets = file.path.slice(folder.index + folder[0].length);
            const assetPath = belowAssets.replaceAll(REGEXP_SYNTAX_CHARACTERS, String.raw`\$&`);
            const names = [`${ASSET_REFERENCE_PREFIX}/?${assetPath}`];
            for (const specifier of listAliasSpecifiers(file.path, aliases))
                names.push(specifier.replaceAll(REGEXP_SYNTAX_CHARACTERS, String.raw`\$&`));
            const reference = new RegExp(`(?:${names.join('|')})${ASSET_REFERENCE_SUFFIX}`, 'u');
            return texts.every(({ path, text, matches }) => {
                if (matches(file.path) || reference.test(text)) return false;
                const slash = path.lastIndexOf('/');
                return !text.includes(posix.relative(slash === -1 ? '' : path.slice(0, slash), file.path));
            });
        })
        .map((file) => ({
            file: file.path,
            line: 1,
            rule: UNUSED_ASSET_RULE,
            message: UNUSED_ASSET_MESSAGE,
        }));
}

export const SITE_UNUSED_ASSETS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'site/unused-assets': { check: checkSiteUnusedAssets, explanations: UNUSED_ASSET_EXPLANATIONS },
};
