import type { Node } from 'web-tree-sitter';
import type { ComponentScript } from '#cli/types/parsers.ts';
import { COMPONENT_EXTENSION } from '#cli/config/parsers/code.ts';
import { findGrammarByExtension } from '#cli/parsers/code/grammars.ts';
import { parseComponentSources } from '#cli/parsers/code/components.ts';

export function getStringLiteral(node: Node | null | undefined): string | undefined {
    if (node?.type === 'string') return node.text.slice(1, -1);
    const isStaticTemplate =
        node?.type === 'template_string' && node.namedChildren.every(({ type }) => type !== 'template_substitution');
    return isStaticTemplate ? node.text.slice(1, -1) : undefined;
}

export async function listJavascriptSources(path: string, text: string): Promise<ComponentScript[]> {
    if (!COMPONENT_EXTENSION.test(path))
        return [{ grammar: findGrammarByExtension(path) ?? 'typescript', source: text }];
    const { scripts } = await parseComponentSources(text, path);
    return scripts;
}
