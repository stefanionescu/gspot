import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { setFlagsFromString } from 'node:v8';
import { remember } from '#cli/system/cache.ts';
import { GspotError } from '#cli/system/errors.ts';
import { getExtension } from '#cli/system/paths.ts';
import { setImmediate } from 'node:timers/promises';
import { NOT_LINE_BREAK } from '#cli/config/system.ts';
import { readCacheFolder } from '#cli/system/environment.ts';
import { readTrackedText } from '#cli/system/files/reads.ts';
import { Parser, Language, type Tree } from 'web-tree-sitter';
import type { ParseCache, SourceTree, GrammarName, ParserGrammars, GrammarSourceFiles } from '#cli/types/parsers.ts';

import {
    HTML_COMMENT,
    TAG_GRAMMARS,
    GRAMMARS_FOLDER,
    SWIFT_WASM_FLAGS,
    GRAMMAR_EXTENSIONS,
    PARSES_BETWEEN_TURNS,
    GRAMMAR_FILE_EXTENSION,
    HTML_ALTERNATE_COMMENT_END,
} from '#cli/config/parsers/code.ts';

const PARSED_TREES = Symbol('parsed trees');

const grammars: ParserGrammars = {
    runtime: undefined,
    parsers: new Map(),
    parses: 0,
};

function readGrammar(grammar: GrammarName): Buffer {
    try {
        return readFileSync(join(readCacheFolder(), GRAMMARS_FOLDER, `${grammar}${GRAMMAR_FILE_EXTENSION}`));
    } catch (error) {
        if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
        throw new GspotError('tool', `The ${grammar} grammar is not installed. Run gspot install.`, { cause: error });
    }
}

async function readLanguage(grammar: GrammarName): Promise<Language> {
    const bytes = readGrammar(grammar);
    try {
        return await Language.load(bytes);
    } catch (error) {
        const grammarPath = join(readCacheFolder(), GRAMMARS_FOLDER, `${grammar}${GRAMMAR_FILE_EXTENSION}`);
        throw new GspotError('tool', `The ${grammar} grammar in ${grammarPath} is damaged. Run gspot install.`, {
            cause: error,
        });
    }
}

async function buildParser(grammar: GrammarName): Promise<Parser> {
    if (grammar === 'swift') for (const flag of SWIFT_WASM_FLAGS) setFlagsFromString(flag);
    grammars.runtime ??= Parser.init();
    await grammars.runtime;
    const language = await readLanguage(grammar);
    const parser = new Parser();
    parser.setLanguage(language);
    return parser;
}

function getParser(grammar: GrammarName): Promise<Parser> {
    const path = join(readCacheFolder(), GRAMMARS_FOLDER, `${grammar}${GRAMMAR_FILE_EXTENSION}`);
    let parser = grammars.parsers.get(path);
    if (parser === undefined) {
        parser = buildParser(grammar);
        grammars.parsers.set(path, parser);
        // A missing or damaged grammar stays out of the cache, so the next parse reads the file that install wrote.
        parser.catch(() => grammars.parsers.delete(path));
    }
    return parser;
}

/**
Detect the grammar of a file from its extension, in any letter case, and else from its tags, so that a script without an
extension takes the grammar of its shebang. The extension of a declaration file, such as `.d.ts`, names no grammar.
*/
export function detectGrammar(file: { path: string; tags: readonly string[] }): GrammarName | undefined {
    const extension = getExtension(file.path);
    const grammar = Object.entries(GRAMMAR_EXTENSIONS).find(([, extensions]) => extensions.includes(extension))?.[0];
    if (grammar !== undefined) return grammar as GrammarName;
    return Object.entries(TAG_GRAMMARS).find(([tag]) => file.tags.includes(tag))?.[1];
}

/**
Share one parse per run, and give each reader its own tree handle to dispose.

The html grammar reads a text whose comments end where a browser ends them. Each <!--> or <!---> that opens a comment is
blanked, and a comment that ends with --!> ends with --> instead. Every offset stays. The pass reads each <!-- as the
start of a comment, also one inside an attribute value or a script.
*/
export async function parseSource(grammar: GrammarName, text: string, cache?: ParseCache): Promise<Tree & Disposable> {
    grammars.parses += 1;
    if (grammars.parses % PARSES_BETWEEN_TURNS === 0) await setImmediate();
    const parser = await getParser(grammar);
    const source =
        grammar === 'html'
            ? text.replaceAll(HTML_COMMENT, (comment: string, empty: string | undefined) => {
                  if (empty !== undefined)
                      return comment.replaceAll(NOT_LINE_BREAK, (character) => ' '.repeat(character.length));
                  if (!comment.endsWith(HTML_ALTERNATE_COMMENT_END)) return comment;
                  return `${comment.slice(0, -HTML_ALTERNATE_COMMENT_END.length)} -->`;
              })
            : text;
    const resources = cache?.resources;
    const tree =
        cache === undefined || resources === undefined
            ? (parser.parse(source) as Tree)
            : remember(cache.cache, PARSED_TREES, JSON.stringify([grammar, text]), () => {
                  const parsed = parser.parse(source) as Tree;
                  resources.push({
                      [Symbol.dispose]: () => {
                          parsed.delete();
                      },
                  });
                  return parsed;
              }).copy();
    return Object.assign(tree, {
        [Symbol.dispose]: () => {
            tree.delete();
        },
    });
}

/**
Read the files, lend each parsed tree to a visitor, then release its handle.

@param visit reads one tree; syntax nodes must not leave this callback.
*/
export async function visitParsedSources<Grammar extends GrammarName>(
    sources: GrammarSourceFiles<Grammar>,
    visit: (source: SourceTree<Grammar>) => void,
): Promise<void> {
    for (const file of sources.files) {
        const text = readTrackedText(sources.cache, file.path);
        using tree = await parseSource(file.grammar, text, sources);
        visit({ path: file.path, grammar: file.grammar, text, rootNode: tree.rootNode });
    }
}
