import { visit } from 'unist-util-visit';
import { LINE_BREAK } from '#cli/config/system.ts';
import type { TextRange } from '#cli/types/system.ts';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { FENCE_TITLE } from '#cli/config/parsers/formats.ts';
import type { SourceComment } from '#cli/types/parsers/code.ts';
import type { CodeFence, ProseLine, MarkdownNode } from '#cli/types/parsers/formats.ts';

function parseFenceTitle(attributes: string | null | undefined): string | undefined {
    const title = FENCE_TITLE.exec(attributes ?? '');
    if (title === null) return undefined;
    return title[1] ?? title[2] ?? title[3];
}

/**
Take the offsets of a node that fromMarkdown parsed. The parser gives every node its position, so a node without one is
a defect.
*/
export function getMarkdownRange(node: MarkdownNode): TextRange {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start === undefined || end === undefined)
        throw new Error(`The Markdown parser gave no position to a ${node.type} node.`);
    return { start, end };
}

export function listCodeFences(text: string): CodeFence[] {
    const fences: CodeFence[] = [];
    visit(fromMarkdown(text), 'code', (node) => {
        if (node.position === undefined) return;
        fences.push({
            language: node.lang ?? '',
            attributes: node.meta ?? '',
            body: node.value,
            startLine: node.position.start.line,
            endLine: node.position.end.line,
        });
    });
    return fences;
}

export function listMarkdownTexts(text: string): Array<Pick<SourceComment, 'line' | 'text'>> {
    const texts: Array<Pick<SourceComment, 'line' | 'text'>> = [];
    visit(fromMarkdown(text), 'text', (node) => {
        if (node.position !== undefined) texts.push({ line: node.position.start.line, text: node.value });
    });
    return texts;
}

/**
Read example titles with the prose so a reference can precede the example. A titled block shows a file,
even when its language also names a shell.
*/
export function parseMarkdownProse(
    text: string,
    commandFences: ReadonlySet<string>,
): { lines: ProseLine[]; examples: Set<string> } {
    const lines: ProseLine[] = [];
    const examples = new Set<string>();
    const addLines = (
        value: string,
        position: { start: { line: number } } | undefined,
        { isFenced }: { isFenced: boolean },
    ): void => {
        const first = (position?.start.line ?? 1) + (isFenced ? 1 : 0);
        for (const [index, line] of value.split(LINE_BREAK).entries())
            lines.push({ number: first + index, text: line, command: isFenced });
    };
    visit(fromMarkdown(text), (node) => {
        if (node.type === 'code') {
            const title = parseFenceTitle(node.meta);
            if (title !== undefined) examples.add(title);
            else if (commandFences.has(node.lang ?? '')) addLines(node.value, node.position, { isFenced: true });
            return;
        }
        if (node.type === 'definition') addLines(node.url, node.position, { isFenced: false });
        else if (node.type === 'text' || node.type === 'inlineCode')
            addLines(node.value, node.position, { isFenced: false });
    });
    return { lines, examples };
}
