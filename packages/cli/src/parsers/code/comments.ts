import { CST, Lexer } from 'yaml';
import { visit } from 'unist-util-visit';
import type { Node } from 'web-tree-sitter';
import { getExtension } from '#cli/system/paths.ts';
import type { TextRange } from '#cli/types/system.ts';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { findDocstring } from '#cli/parsers/code/python.ts';
import { parseTomlFile } from '#cli/parsers/formats/toml/parse.ts';
import { getMarkdownRange } from '#cli/parsers/formats/markdown.ts';
import { parseSqlFile, listSqlTokens } from '#cli/parsers/code/sql.ts';
import { parseComponentSources } from '#cli/parsers/code/components.ts';
import { parseSource, detectGrammar } from '#cli/parsers/code/grammars.ts';
import { getPosition, replaceRanges } from '#cli/system/text/positions.ts';
import { NOT_LINE_BREAK, DECLARATION_EXTENSIONS } from '#cli/config/system.ts';
import { getTomlRange, parseTomlSyntax } from '#cli/parsers/formats/toml/syntax.ts';
import { findFunctionBody, getFunctionLanguage } from '#cli/parsers/code/plpgsql.ts';
import type { ParseCache, GrammarName, CommentParser, SourceComment, ComponentBlock } from '#cli/types/parsers.ts';

import {
    MDX_ESM,
    COMMENT_NODES,
    ASTRO_EXTENSION,
    HTML_COMMENT_END,
    BLOCK_COMMENT_END,
    MARKUP_TEXT_NODES,
    COMMENT_EXPRESSION,
    YAML_SCALAR_TOKENS,
    QUOTED_VALUE_NODES,
    STYLE_LINE_COMMENT,
    HTML_EMPTY_COMMENT,
    PYTHON_DEFINITION_NODES,
} from '#cli/config/parsers/code.ts';

function buildComment(text: string, start: number, end: number, line: number): SourceComment {
    const lineStart = text.lastIndexOf('\n', start - 1) + 1;
    const newline = text.indexOf('\n', end);
    const lineEnd = newline === -1 ? text.length : newline;
    return {
        start,
        end,
        line,
        text: text.slice(start, end),
        standalone: text.slice(lineStart, start).trim() === '' && text.slice(end, lineEnd).trim() === '',
    };
}

function parseYamlComments(text: string): SourceComment[] {
    const comments: SourceComment[] = [];
    let offset = 0;
    let line = 1;
    let isScalar = false;
    const tokens = new Lexer().lex(text);
    for (const token of tokens) {
        const kind = CST.tokenType(token);
        if (!isScalar && YAML_SCALAR_TOKENS.has(kind ?? '')) {
            isScalar = kind === 'scalar';
            continue;
        }
        if (!isScalar && kind === 'comment') {
            comments.push(buildComment(text, offset, offset + token.length, line));
        }
        isScalar = false;
        offset += token.length;
        line += token.split('\n').length - 1;
    }
    return comments;
}

function parseSqlComments(text: string): SourceComment[] {
    const comments: SourceComment[] = [];
    let position = 0;
    let line = 1;
    for (const { start, end, kind } of listSqlTokens(text)) {
        line += text.slice(position, start).split('\n').length - 1;
        position = start;
        if (kind !== 'line-comment' && kind !== 'block-comment') continue;
        comments.push(buildComment(text, start, end, line));
    }
    return comments;
}

function buildMarkdownHtmlSource(text: string): string {
    // The blanked text keeps its line breaks, so offsets and lines stay where the text has them.
    const masked = text.replaceAll(NOT_LINE_BREAK, (character) => ' '.repeat(character.length));
    const ranges: TextRange[] = [];
    visit(fromMarkdown(text), 'html', (node) => {
        ranges.push(getMarkdownRange(node));
    });
    return replaceRanges(masked, text, ranges);
}

function parseTomlComments(text: string, path: string): SourceComment[] {
    return parseTomlSyntax(text, parseTomlFile(path, text)).comments.map((comment) => {
        const [start, end] = getTomlRange(comment);
        return buildComment(text, start, end, comment.loc.start.line);
    });
}

/**
Keep the comments in the order of the text, and drop each comment that starts inside an earlier one, so that no two
comments overlap.
*/
function dropOverlappingComments(comments: SourceComment[]): SourceComment[] {
    const sorted = comments.toSorted((left, right) => left.start - right.start || right.end - left.end);
    const kept: SourceComment[] = [];
    for (const comment of sorted) if (comment.start >= (kept.at(-1)?.end ?? 0)) kept.push(comment);
    return kept;
}

/**
Read the block comments of a style, and each // comment that starts a line. A // comment ends at its line end, so a /*
inside it opens no block comment: the grammar reads the style with every /* of these lines blanked. The rest of each
line stays, as a block comment that holds the line can end in it. Where a block comment holds a // comment,
parseComments keeps the block comment, which starts first.
*/
async function parseStyleComments({ grammar, source }: ComponentBlock, cache?: ParseCache): Promise<SourceComment[]> {
    const lines = source
        .matchAll(STYLE_LINE_COMMENT)
        .map(({ 0: match, index }) =>
            buildComment(source, index, index + match.length, getPosition(source, index).line),
        )
        .filter(({ standalone }) => standalone)
        .toArray();
    const masked = replaceRanges(source, source.replaceAll('/*', '  '), lines);
    const blocks = await parseGrammarComments(grammar, source, { source: masked, cache });
    return [...blocks, ...lines];
}

async function parseComponentComments(text: string, path: string, cache?: ParseCache): Promise<SourceComment[]> {
    const { markup, scripts, styles } = await parseComponentSources(path, text, cache);
    const comments = await parseGrammarComments(markup.grammar, markup.source, { cache });
    if (getExtension(path) === ASTRO_EXTENSION)
        comments.push(
            ...markup.source
                .matchAll(COMMENT_EXPRESSION)
                .map(({ 0: match, index }) =>
                    buildComment(markup.source, index, index + match.length, getPosition(markup.source, index).line),
                )
                .map((comment) => ({
                    ...comment,
                    text: comment.text.slice(1, -1),
                })),
        );
    for (const { grammar, source } of scripts)
        comments.push(...(await parseGrammarComments(grammar, source, { cache })));
    for (const style of styles) comments.push(...(await parseStyleComments(style, cache)));
    return comments;
}

async function parseMdxComments(text: string, cache?: ParseCache): Promise<SourceComment[]> {
    let masked = text;
    const ranges: TextRange[] = [];
    visit(fromMarkdown(text), (node) => {
        if (node.type !== 'code' && node.type !== 'inlineCode') return;
        ranges.push(getMarkdownRange(node));
    });
    // Blanked code and ESM keep their line breaks, so offsets and lines stay where the text has them.
    masked = replaceRanges(
        masked,
        text.replaceAll(NOT_LINE_BREAK, (character) => ' '.repeat(character.length)),
        ranges,
    ).replaceAll(MDX_ESM, (segment) => segment.replaceAll(NOT_LINE_BREAK, (character) => ' '.repeat(character.length)));
    const markup = await parseGrammarComments('html', text, { source: buildMarkdownHtmlSource(text), cache });
    return [
        ...masked
            .matchAll(COMMENT_EXPRESSION)
            .map(({ 0: match, index }) =>
                buildComment(text, index, index + match.length, getPosition(text, index).line),
            )
            .map((comment) => ({
                ...comment,
                text: comment.text.slice(1, -1),
            })),
        ...markup,
    ];
}

/**
List the docstrings of a Python module, class, or function, and of the classes and the functions in it.
*/
function listDocstrings(owner: Node): Node[] {
    // descendantsOfType also lists the node it starts from, so the search starts at the children of the owner.
    const definitions = owner.namedChildren.flatMap((child) => child.descendantsOfType([...PYTHON_DEFINITION_NODES]));
    return [owner, ...definitions].map((node) => findDocstring(node)?.node).filter((node) => node !== undefined);
}

/**
List the comments of a SQL file. parseSqlComments reads the dollar-quoted body of a function or a DO block as one
string, so the comments of each PL/pgSQL or SQL body join the list at their offset and line in the file. A body in
another language, such as PL/v8, is left out, as that language can read a SQL comment marker as code.
*/
async function parseSqlFileComments(text: string, _path: string, cache: ParseCache): Promise<SourceComment[]> {
    const { statements } = await parseSqlFile(text, cache.cache);
    const bodyComments = statements.flatMap((statement) => {
        if (statement.kind !== 'CreateFunctionStmt' && statement.kind !== 'DoStmt') return [];
        const language = getFunctionLanguage(statement);
        const body = language === 'plpgsql' || language === 'sql' ? findFunctionBody(text, statement) : undefined;
        if (body === undefined) return [];
        const bodyLine = getPosition(text, body.start).line;
        return parseSqlComments(body.text).map(({ start, end, line }) =>
            buildComment(text, body.start + start, body.start + end, bodyLine + line - 1),
        );
    });
    return [...parseSqlComments(text), ...bodyComments];
}

/**
Count the lines that hold more than a blank once the ranges are blanked out. The ranges overlap none of each other.
*/
function countLinesOutside(text: string, ranges: readonly TextRange[]): number {
    const sorted = ranges.toSorted((left, right) => left.start - right.start);
    return replaceRanges(
        text,
        text.replaceAll(NOT_LINE_BREAK, (character) => ' '.repeat(character.length)),
        sorted,
    )
        .split('\n')
        .filter((line) => line.trim() !== '').length;
}

function countNodeCodeLines(node: Node, grammar: GrammarName | 'sql'): number {
    const skipped = [
        ...node
            .descendantsOfType([...COMMENT_NODES])
            .filter((node) => !QUOTED_VALUE_NODES.has(node.parent?.type ?? '')),
        ...(grammar === 'python' ? listDocstrings(node) : []),
    ];
    const offset = node.startIndex;
    return countLinesOutside(
        node.text,
        skipped.map(({ startIndex, endIndex }) => ({ start: startIndex - offset, end: endIndex - offset })),
    );
}

const COMMENT_PARSERS = new Map<string, CommentParser>([
    ['.vue', parseComponentComments],
    ['.svelte', parseComponentComments],
    ['.astro', parseComponentComments],
    ['.toml', parseTomlComments],
    ['.yaml', parseYamlComments],
    ['.yml', parseYamlComments],
    ['.sql', parseSqlFileComments],
    ['.pgsql', parseSqlFileComments],
    ['.psql', parseSqlFileComments],
    ['.html', (text, _path, cache) => parseGrammarComments('html', text, { cache })],
    ['.htm', (text, _path, cache) => parseGrammarComments('html', text, { cache })],
    [
        '.md',
        (text, _path, cache) => parseGrammarComments('html', text, { source: buildMarkdownHtmlSource(text), cache }),
    ],
    ['.mdx', (text, _path, cache) => parseMdxComments(text, cache)],
    ['.css', (text, _path, cache) => parseGrammarComments('css', text, { cache })],
]);

export function stripCommentEnd(text: string): string {
    if (text.startsWith('/*')) return text.replace(BLOCK_COMMENT_END, '').trimEnd();
    return text.startsWith('<!--') ? text.replace(HTML_COMMENT_END, '').trimEnd() : text.trimEnd();
}

/**
List the comments of a text that one grammar reads. In html, each <!--> or <!---> in markup text is an empty comment of
its own.
*/
export async function parseGrammarComments(
    grammar: GrammarName,
    text: string,
    { source = text, cache }: { source?: string; cache?: ParseCache | undefined } = {},
): Promise<SourceComment[]> {
    using tree = await parseSource(grammar, source, cache);
    const comments = tree.rootNode
        .descendantsOfType([...COMMENT_NODES])
        .filter((node) => !QUOTED_VALUE_NODES.has(node.parent?.type ?? ''))
        .map((node) => buildComment(text, node.startIndex, node.endIndex, node.startPosition.row + 1));
    if (grammar !== 'html') return comments;
    const empty = source
        .matchAll(HTML_EMPTY_COMMENT)
        .map(({ 0: match, index }) => buildComment(text, index, index + match.length, getPosition(text, index).line))
        .filter(({ start }) => MARKUP_TEXT_NODES.has(tree.rootNode.descendantForIndex(start)?.type ?? ''))
        .toArray();
    return [...comments, ...empty];
}

export async function parseComments(
    path: string,
    text: string,
    tags: readonly string[],
    cache: ParseCache,
): Promise<SourceComment[]> {
    if (DECLARATION_EXTENSIONS.includes(getExtension(path.toLowerCase())))
        return parseGrammarComments('typescript', text, { cache });
    const grammar = detectGrammar({ path, tags });
    if (grammar !== undefined) return parseGrammarComments(grammar, text, { cache });
    const parser = COMMENT_PARSERS.get(getExtension(path));
    return parser === undefined ? [] : dropOverlappingComments(await parser(text, path, cache));
}

/**
Count the code lines of a piece of one language, such as a function body: the lines that hold more than a blank, a
comment, or a Python docstring. A piece that a parsed tree holds is counted from its node, without parsing its text again.
*/
export async function countCodeLines(
    piece: string | Node,
    grammar: GrammarName | 'sql',
    cache: ParseCache,
): Promise<number> {
    if (typeof piece !== 'string') return countNodeCodeLines(piece, grammar);
    if (grammar === 'sql') return countLinesOutside(piece, parseSqlComments(piece));
    using tree = await parseSource(grammar, piece, cache);
    return countNodeCodeLines(tree.rootNode, grammar);
}

/**
Count the code lines of a file: the lines that hold more than a blank, a comment that parseComments lists for the file,
or a Python docstring.
*/
export async function countFileCodeLines(
    file: { path: string; tags: readonly string[] },
    text: string,
    language: GrammarName | 'sql',
    cache: ParseCache,
): Promise<number> {
    const comments = await parseComments(file.path, text, file.tags, cache);
    using tree = language === 'python' ? await parseSource('python', text, cache) : undefined;
    const docstrings = tree === undefined ? [] : listDocstrings(tree.rootNode);
    const ranges = docstrings.map((node) => ({ start: node.startIndex, end: node.endIndex }));
    return countLinesOutside(text, [...comments, ...ranges]);
}
